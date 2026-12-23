import {useEffect,useMemo,useRef,useState} from "react";
import {PDFDocument,StandardFonts,rgb} from "pdf-lib";
import {CalendarDays,Download,FileSignature,Search,ShieldCheck,ImagePlus,RefreshCw,CheckSquare,Square} from "lucide-react";
import api from "../services/api";
import {useAuth} from "../context/AuthContext";
import {getMergedBillingPdfs} from "../utils/billingPdfStore";

const today=()=>new Date().toISOString().slice(0,10);
const safe=s=>String(s||"").replace(/[\\/:*?"<>|]/g,"-").replace(/\s+/g," ").trim().slice(0,90)||"NA";
const money=n=>Number(n||0).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
const date=v=>v?new Date(v).toLocaleDateString("en-IN"):"—";
function crc32(bytes){let c=~0;for(const b of bytes){c^=b;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^~0)>>>0;}
function zipFiles(items){
 const enc=new TextEncoder(),local=[],central=[];let offset=0;
 for(const item of items){const name=enc.encode(item.name),data=item.bytes,crc=crc32(data),size=data.length;
  const h=new Uint8Array(30+name.length),v=new DataView(h.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint32(14,crc,true);v.setUint32(18,size,true);v.setUint32(22,size,true);v.setUint16(26,name.length,true);h.set(name,30);local.push(h,data);
  const c=new Uint8Array(46+name.length),d=new DataView(c.buffer);d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint32(16,crc,true);d.setUint32(20,size,true);d.setUint32(24,size,true);d.setUint16(28,name.length,true);d.setUint32(42,offset,true);c.set(name,46);central.push(c);offset+=h.length+size;
 }
 const centralSize=central.reduce((n,x)=>n+x.length,0),end=new Uint8Array(22),dv=new DataView(end.buffer);dv.setUint32(0,0x06054b50,true);dv.setUint16(8,items.length,true);dv.setUint16(10,items.length,true);dv.setUint32(12,centralSize,true);dv.setUint32(16,offset,true);
 return new Blob([...local,...central,end],{type:"application/zip"});
}
async function makeInvoicePdf(bill,signature,placement){
 const pdf=await PDFDocument.create();
 const page=pdf.addPage([595.28,841.89]); // A4 portrait
 const font=await pdf.embedFont(StandardFonts.Helvetica);
 const bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const italic=await pdf.embedFont(StandardFonts.HelveticaOblique);
 const boldItalic=await pdf.embedFont(StandardFonts.HelveticaBoldOblique);
 const ink=rgb(.08,.08,.08),muted=rgb(.28,.28,.28),rule=rgb(.12,.12,.12),light=rgb(.94,.94,.94);
 const txt=(value,x,y,size=8,face=font,opts={})=>{
  const valueText=String(value??"").replace(/[^\x20-\x7E]/g," ");
  page.drawText(valueText,{x,y,size,font:face,color:opts.color||ink,maxWidth:opts.maxWidth||500});
 };
 const line=(x1,y1,x2,y2,thickness=.65)=>page.drawLine({start:{x:x1,y:y1},end:{x:x2,y:y2},thickness,color:rule});
 const rect=(x,y,w,h)=>page.drawRectangle({x,y,width:w,height:h,borderColor:rule,borderWidth:.65});
 const fmt=v=>Number(v||0).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
 const fmtDate=v=>v?new Date(v).toLocaleDateString("en-GB",{day:"2-digit",month:"2-digit",year:"numeric"}):"";
 const client=bill.client||{},assignment=bill.assignment||{};
 const clientName=client.name||"";
 const address=String(client.address||"").split(/\r?\n/).filter(Boolean);
 const serviceAmount=Number((bill.billingLines||[]).reduce((sum,item)=>sum+Number(item.amount||0),0)||bill.serviceAmount||bill.amount||0);
 const outOfPocket=Number(bill.outOfPocketExpense||0);
 const taxable=Number(bill.taxableAmount??(serviceAmount+outOfPocket));
 const taxes=Array.isArray(bill.taxBreakdown)?bill.taxBreakdown:[];
 const gstRate=Number(bill.gstRate||18);
 const shownTaxes=taxes.length?taxes:[
  {name:"CGST",rate:gstRate/2,amount:taxable*gstRate/200},
  {name:"SGST",rate:gstRate/2,amount:taxable*gstRate/200}
 ].filter(t=>Number(t.amount)>0);
 const totalTax=shownTaxes.reduce((sum,t)=>sum+Number(t.amount||0),0);
 const invoiceTotal=Number(bill.amountReceivable??bill.netAmount??(taxable+totalTax));
 const description=String(bill.narration||bill.sacDescription||(bill.billingLines||[]).map(x=>x.workDetails).filter(Boolean).join("; ")||"Professional services rendered").trim();
 const state=bill.placeOfSupply||client.state?.name||"Maharashtra";
 const assignDate=assignment.transactionDate||assignment.scheduledDate||bill.fromDate||bill.transactionDate;
 const ay=assignment.assessmentYear||bill.assessmentYear||"—";
 const assignName=assignment.assignmentType||assignment.title||bill.title||"Assignment";
 const filename=`${safe(bill.referenceNo)}-${safe(ay)}-${safe(clientName)}-${safe(assignName)}-${safe(fmtDate(assignDate))}`;
 const words=value=>{
  const n=Math.round(Math.abs(Number(value)||0)),one=["","ONE","TWO","THREE","FOUR","FIVE","SIX","SEVEN","EIGHT","NINE","TEN","ELEVEN","TWELVE","THIRTEEN","FOURTEEN","FIFTEEN","SIXTEEN","SEVENTEEN","EIGHTEEN","NINETEEN"],ten=["","","TWENTY","THIRTY","FORTY","FIFTY","SIXTY","SEVENTY","EIGHTY","NINETY"];
  const u100=x=>x<20?one[x]:ten[Math.floor(x/10)]+(x%10?" "+one[x%10]:"");
  const u1000=x=>x>=100?one[Math.floor(x/100)]+" HUNDRED"+(x%100?" "+u100(x%100):""):u100(x);
  let x=n,out=[];for(const [size,label] of [[10000000,"CRORE"],[100000,"LAKH"],[1000,"THOUSAND"],[1,""]]){const q=Math.floor(x/size);if(q){out.push(u1000(q)+(label?" "+label:""));x%=size;}}
  return out.join(" ")||"ZERO";
 };
 const amountWords=`RUPEES ${words(invoiceTotal)} ONLY`;

 // Header mirrors the organisation's existing printed tax-invoice layout.
 // Firm identity: fixed left column, matching the supplied letterhead.
 const firmName="B. S. Shah & Co.";
 txt(firmName,28,805,15,boldItalic);
 txt("(Original for Recipient)",445,829,6,italic);
 txt("Chartered Accountants",28,792,8,italic);
 txt("203, Crystal Tower,",28,779,7.5);
 txt("75, Gundavali Road No.3,",28,769,7.5);
 txt("Off. Sir M.V. Road, Andheri (East),",28,759,7.5);
 txt("Mumbai - 400 069.",28,749,7.5);

 // Contact and statutory information: aligned label / separator / value columns.
 const contact=[["Telephones","40028484/85/86"],["Email","cam@bsshahco.com"],["PAN","AABFB1009R"],["GSTIN.","27AABFB1009R1ZG"],["MSME No.","UDYAM-MH-18-0156852"],["SAC","998231  Corporate Tax consultancy"]];
 let cy=805;
 for(const [k,v] of contact){
  txt(k,328,cy,7.5,bold);
  txt(":",382,cy,7.5,bold);
  txt(v,394,cy,7.5);
  cy-=11;
 }

 // Centred title and underline.
 const invoiceHeading="T A X   I N V O I C E";
 const headingWidth=bold.widthOfTextAtSize(invoiceHeading,11);
 txt(invoiceHeading,(595.28-headingWidth)/2,718,11,bold);
 line((595.28-174)/2,714,(595.28+174)/2,714,.8);

 // Invoice / recipient details in two clean, aligned columns.
 txt(`INV. No. :  ${bill.referenceNo||""}`,28,682,8,bold);
 const metaX=330,colonX=424,valueX=436;
 txt("Invoice Date",metaX,682,8,bold);txt(":",colonX,682,8,bold);txt(fmtDate(bill.transactionDate),valueX,682,8,bold);
 txt("Payment Due Date",metaX,668,7,bold);txt(":",colonX,668,7);txt(bill.paymentDue||"Immediate",valueX,668,7);
 txt("Place of Supply & State",metaX,654,7,bold);txt(":",colonX,654,7);txt(state, valueX,654,7);
 txt("State Code",metaX,640,7,bold);txt(":",colonX,640,7);txt((client.gstNo||"").slice(0,2)||"27",valueX,640,7);

 // Bill-to block: consistent hierarchy and compact line spacing.
 txt("Bill To",28,642,7.5,bold);line(28,640,53,640,.45);
 txt(`M/s. ${clientName}`,28,628,7.5,bold);
 let ayAddr=617;
 for(const a of address.slice(0,4)){txt(a,28,ayAddr,7);ayAddr-=9;}
 txt(`PAN : ${client.panNo||""}`,28,ayAddr-1,7);
 txt(`GSTIN : ${client.gstNo||""}`,28,ayAddr-11,7);
 txt("Purchase Order No.",metaX,616,7,bold);txt(":",colonX,616,7);txt(bill.poNumber||"",valueX,616,7);
 txt("Purchase Order Date",metaX,602,7,bold);txt(":",colonX,602,7);txt(fmtDate(bill.poDate),valueX,602,7);

 // Main bordered service table, sized like the supplied invoice.
 const left=28,right=567,split=492,top=520,bottom=129;
 rect(left,bottom,right-left,top-bottom);
 line(split,bottom,split,top,.65);
 txt("RUPEES",510,top-13,7,bold);
 txt("Being Our Charges for Professional Services rendered in connection with :-",left+10,top-15,7,bold);
 const descLines=description.match(/.{1,105}(\s|$)/g)||[description];
 let dy=top-32;for(const ln of descLines.slice(0,18)){txt(ln.trim(),left+10,dy,7);dy-=10;}
 txt(fmt(serviceAmount),505,top-38,7);
 // Bottom summary area within the same outer table.
 const summaryRows=[
  ["+ Out of Pocket Expenses",outOfPocket,""],
  ["Total Value",taxable,""],
  ...shownTaxes.map(t=>[`+ ${String(t.name||"GST").toUpperCase()}`,Number(t.amount||0),`${Number(t.rate||0).toFixed(2)} %`]),
  ["Total Tax",totalTax,""],
  ["Tax subject to Reverse Charge","Nil",""],
  ["Total Invoice Amount",invoiceTotal,""]
 ];
 // Compact tax-summary positions matching the user's reference invoice.
 // Keep the summary grouped at the bottom of the service table.
 const summaryY=[296,258,238,218,192,169,142];
 for(let i=0;i<summaryRows.length;i++){
  const [label,val,rate]=summaryRows[i],sy=summaryY[i],isGrand=i===summaryRows.length-1,isTotal=label==="Total Tax";
  if(isTotal||isGrand)line(left,sy+10,right,sy+10,.55);
  txt(label,left+10,sy,7,isGrand||isTotal?bold:font);
  if(rate)txt(rate,430,sy,7);
  txt(typeof val==="number"?fmt(val):val,505,sy,7,isGrand||isTotal?bold:font);
 }
 // The outer table border is the only bottom separator; an extra inner rule here
 // used to cross the "Tax subject to Reverse Charge" row on compact invoices.
 txt(amountWords,28,112,7,bold);

 // Bank details and authorisation footer. Signature is always directly above the
 // "Authorised Signatory" line, matching the supplied printed invoice.
 rect(28,52,365,54);
 txt("Our Bank Details :",34,94,7,bold);
 txt("Bank Name :   HDFC Bank",34,82,7);
 txt("Branch :   Andheri (E)",230,82,7);
 txt("Account No. :   00862020000449",34,70,7);
 txt("IFSC Code :   HDFC0000086",230,70,7);
 txt("E. & O. E.",28,39,6);
 const authoriseCenterX=478;
 const firmLine="For B. S. Shah & Co.";
 const charteredLine="Chartered Accountants";
 txt(firmLine,authoriseCenterX-bold.widthOfTextAtSize(firmLine,7)/2,103,7,bold);
 txt(charteredLine,authoriseCenterX-italic.widthOfTextAtSize(charteredLine,6)/2,94,6,italic);
 if(signature){
  try{
   const image=signature.type==="image/png"?await pdf.embedPng(signature.bytes):await pdf.embedJpg(signature.bytes);
   const ratio=image.width/image.height;
   const pdfPointsPerPreviewPixel=595.28/420;
   const drawW=Math.max(40,Math.min(140,Number(placement?.width)||60))*pdfPointsPerPreviewPixel;
   const drawH=drawW/ratio;
   const x=Math.max(0,Math.min(595.28-drawW,(Number(placement?.x)||75)/100*595.28));
   const topY=Math.max(0,Math.min(841.89-drawH,(Number(placement?.y)||92)/100*841.89));
   const y=841.89-topY-drawH;
   page.drawImage(image,{x,y,width:drawW,height:drawH});
  }catch(err){throw new Error("The signature image could not be embedded. Please upload a valid PNG or JPG.");}
 }
 const authorisedLabel="Authorised Signatory";
 txt(authorisedLabel,authoriseCenterX-bold.widthOfTextAtSize(authorisedLabel,7)/2,27,7,bold);
 return {bytes:await pdf.save(),filename};
}
export default function BillingPdfGenerationPage(){
 const {user}=useAuth();const previewRef=useRef(null);const signatureDragRef=useRef(null);const [bills,setBills]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(""),[from,setFrom]=useState(today()),[to,setTo]=useState(today()),[search,setSearch]=useState(""),[selected,setSelected]=useState([]),[mergedPdfs,setMergedPdfs]=useState([]),[selectedMerged,setSelectedMerged]=useState([]),[busy,setBusy]=useState(false),[mode,setMode]=useState("IMAGE"),[signature,setSignature]=useState(null),[signatureName,setSignatureName]=useState(""),[placement,setPlacement]=useState({x:75,y:92,width:60});
 const load=async()=>{setLoading(true);setError("");try{const [r,merged]=await Promise.all([api.get("/transactions/billing",{params:{status:"ALL",limit:200}}),getMergedBillingPdfs()]);setBills(r.data.data||[]);setMergedPdfs(merged);}catch(e){setError(e.response?.data?.message||"Unable to load billing records or locally saved merged PDFs.");}finally{setLoading(false);}};
 useEffect(()=>{load();},[]);
 const visible=useMemo(()=>bills.filter(b=>{const d=new Date(b.transactionDate||b.createdAt).toISOString().slice(0,10);const c=b.client?.name||"",a=b.assignment?.assignmentType||b.assignment?.title||b.title||"";return d>=from&&d<=to&&(!search||`${b.referenceNo} ${c} ${a}`.toLowerCase().includes(search.toLowerCase()));}),[bills,from,to,search]);
 const toggle=id=>setSelected(v=>v.includes(id)?v.filter(x=>x!==id):[...v,id]);
 const selectAll=()=>setSelected(visible.every(b=>selected.includes(b._id))?selected.filter(id=>!visible.some(b=>b._id===id)):[...new Set([...selected,...visible.map(b=>b._id)])]);
 const readSignature=async file=>{if(!file)return;if(!["image/png","image/jpeg"].includes(file.type)){setError("Signature image must be PNG or JPG.");return;}setSignature({type:file.type,bytes:new Uint8Array(await file.arrayBuffer()),previewUrl:URL.createObjectURL(file)});setSignatureName(file.name);setError("");};
 const beginStampDrag=e=>{
  if(!signature||!previewRef.current)return;
  e.preventDefault();
  const page=previewRef.current,stamp=e.currentTarget,stampRect=stamp.getBoundingClientRect();
  signatureDragRef.current={pointerId:e.pointerId,offsetX:e.clientX-stampRect.left,offsetY:e.clientY-stampRect.top,x:placement.x,y:placement.y};
  page.setPointerCapture(e.pointerId);
 };
 const moveStampDrag=e=>{
  const drag=signatureDragRef.current,page=previewRef.current;
  if(!drag||drag.pointerId!==e.pointerId||!page)return;
  const stamp=page.querySelector(".dse-draggable-stamp");if(!stamp)return;
  const rect=page.getBoundingClientRect(),w=stamp.getBoundingClientRect().width,h=stamp.getBoundingClientRect().height;
  const maxX=Math.max(0,100-w/rect.width*100),maxY=Math.max(0,100-h/rect.height*100);
  const x=Math.max(0,Math.min(maxX,(e.clientX-rect.left-drag.offsetX)/rect.width*100));
  const y=Math.max(0,Math.min(maxY,(e.clientY-rect.top-drag.offsetY)/rect.height*100));
  stamp.style.left=`${x}%`;stamp.style.top=`${y}%`;drag.x=x;drag.y=y;
 };
 const endStampDrag=e=>{
  const drag=signatureDragRef.current;if(!drag||drag.pointerId!==e.pointerId)return;
  setPlacement(p=>({...p,x:drag.x,y:drag.y}));signatureDragRef.current=null;
  if(previewRef.current?.hasPointerCapture(e.pointerId))previewRef.current.releasePointerCapture(e.pointerId);
 };
 const dropSignatureFile=async e=>{
  e.preventDefault();const file=e.dataTransfer?.files?.[0];if(!file)return;
  if(!["image/png","image/jpeg"].includes(file.type)){setError("Drop a PNG or JPG DSE image onto the invoice.");return;}
  const rect=previewRef.current?.getBoundingClientRect();
  if(rect)setPlacement(p=>({...p,x:Math.max(0,Math.min(90,(e.clientX-rect.left)/rect.width*100-7)),y:Math.max(0,Math.min(94,(e.clientY-rect.top)/rect.height*100-3))}));
  await readSignature(file);
 };
 const visibleMerged=mergedPdfs.filter(item=>{const d=new Date(item.createdAt).toISOString().slice(0,10);return d>=from&&d<=to;});
 const toggleMerged=id=>setSelectedMerged(v=>v.includes(id)?v.filter(x=>x!==id):[...v,id]);
 const download=async()=>{const chosen=bills.filter(b=>selected.includes(b._id));const chosenMerged=mergedPdfs.filter(item=>selectedMerged.includes(item.id));if(!chosen.length&&!chosenMerged.length)return;setBusy(true);setError("");try{const output=[];for(const b of chosen){const p=await makeInvoicePdf(b,mode==="IMAGE"?signature:null,placement);output.push({name:`Bills/${p.filename}${mode==="IMAGE"&&signature?"-Signed":""}.pdf`,bytes:p.bytes});}for(const item of chosenMerged){output.push({name:`Merged-PDFs/${safe(item.name)}`,bytes:new Uint8Array(await item.blob.arrayBuffer())});}const blob=zipFiles(output),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=`Billing-and-Merged-PDFs-${from}-to-${to}${mode==="IMAGE"&&signature?"-Signed":""}.zip`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){setError(e.message||"Unable to generate combined PDF download.");}finally{setBusy(false);}};
 const [certName,setCertName]=useState("");
 const previewBill=visible.find(b=>selected.includes(b._id))||visible[0]||{};
 const previewClient=previewBill.client||{};
 const previewService=Number((previewBill.billingLines||[]).reduce((sum,x)=>sum+Number(x.amount||0),0)||previewBill.serviceAmount||previewBill.amount||0);
 const previewPocket=Number(previewBill.outOfPocketExpense||0);
 const previewTaxable=Number(previewBill.taxableAmount??(previewService+previewPocket));
 const previewTaxRows=Array.isArray(previewBill.taxBreakdown)&&previewBill.taxBreakdown.length?previewBill.taxBreakdown:[
  {name:"CGST",rate:Number(previewBill.gstRate||18)/2,amount:previewTaxable*Number(previewBill.gstRate||18)/200},
  {name:"SGST",rate:Number(previewBill.gstRate||18)/2,amount:previewTaxable*Number(previewBill.gstRate||18)/200}
 ].filter(x=>Number(x.amount)>0);
 const previewTax=previewTaxRows.reduce((sum,x)=>sum+Number(x.amount||0),0);
 const previewTotal=Number(previewBill.amountReceivable??previewBill.netAmount??(previewTaxable+previewTax));
 const previewMoney=v=>Number(v||0).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
 const previewAddress=String(previewClient.address||"").split(/\r?\n/).filter(Boolean);
 const previewDescription=previewBill.narration||previewBill.sacDescription||(previewBill.billingLines||[]).map(x=>x.workDetails).filter(Boolean).join("; ")||"Professional services rendered";
 return <div className="billing-pdf-page"><header className="billing-pdf-header"><div><span>FINANCE / CLIENT BILLING</span><h1>Billing PDF Generation</h1><p>Find invoices by date, select the required bills and download them together.</p></div><button className="secondary-button" onClick={load}><RefreshCw size={15}/> Refresh</button></header>
 <section className="billing-pdf-filters"><label>From date<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>To date<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label><label className="billing-pdf-search">Search<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Invoice, client or assignment"/></label><button className="secondary-button" onClick={()=>{setFrom(today());setTo(today());setSearch("");}}>Today</button></section>
 <section className="billing-pdf-list"><div className="billing-pdf-list-head"><div><h2>Invoices</h2><p>{visible.length} invoice(s) in selected date range · Today is the default view</p></div><button className="secondary-button" onClick={selectAll}>{visible.length&&visible.every(b=>selected.includes(b._id))?"Clear visible":"Select all visible"}</button></div>
 {loading?<div className="billing-pdf-empty">Loading invoices…</div>:visible.length?<div className="billing-pdf-table-wrap"><table><thead><tr><th></th><th>Invoice No.</th><th>Date</th><th>Client</th><th>Assignment</th><th>AY</th><th>Net Amount</th></tr></thead><tbody>{visible.map(b=><tr key={b._id}><td><input type="checkbox" checked={selected.includes(b._id)} onChange={()=>toggle(b._id)}/></td><td><b>{b.referenceNo}</b></td><td>{date(b.transactionDate)}</td><td>{b.client?.name||"—"}</td><td>{b.assignment?.assignmentType||b.assignment?.title||b.title||"—"}</td><td>{b.assignment?.assessmentYear||b.assessmentYear||"—"}</td><td>₹{money(b.netAmount??b.amountReceivable??b.amount)}</td></tr>)}</tbody></table></div>:<div className="billing-pdf-empty">No invoices found for this date range.</div>}
 </section>
 <section className="billing-pdf-list billing-pdf-merged-list"><div className="billing-pdf-list-head"><div><h2>Recently Merged PDFs</h2><p>{visibleMerged.length} merged PDF(s) saved in this browser for the selected date range. Select them to include in the same ZIP as the bills.</p></div><div className="billing-pdf-merged-actions"><button className="secondary-button" onClick={()=>setSelectedMerged(v=>visibleMerged.every(item=>v.includes(item.id))?v.filter(id=>!visibleMerged.some(item=>item.id===id)):[...new Set([...v,...visibleMerged.map(item=>item.id)])])}>{visibleMerged.length&&visibleMerged.every(item=>selectedMerged.includes(item.id))?"Clear merged PDFs":"Select all merged PDFs"}</button><button className="secondary-button" onClick={async()=>{try{setMergedPdfs(await getMergedBillingPdfs());}catch(e){setError(e.message);}}}><RefreshCw size={15}/> Refresh</button></div></div>
 {visibleMerged.length?<div className="billing-pdf-table-wrap"><table><thead><tr><th></th><th>PDF Name</th><th>Generated</th><th>Documents</th><th>Size</th></tr></thead><tbody>{visibleMerged.map(item=><tr key={item.id}><td><input type="checkbox" checked={selectedMerged.includes(item.id)} onChange={()=>toggleMerged(item.id)}/></td><td><b>{item.name}</b></td><td>{date(item.createdAt)}</td><td>{item.documentCount||"—"}</td><td>{(item.size/1024/1024).toFixed(2)} MB</td></tr>)}</tbody></table></div>:<div className="billing-pdf-empty">No merged PDFs found for this date range. Merge documents in Client PDF Pack; saved packs will appear here.</div>}
 </section>
 <section className="billing-pdf-sign"><div className="billing-pdf-list-head"><div><h2>Digital Signature / DSE</h2><p>Signature is optional. You can download bills and merged PDFs together without uploading a DSE image.</p></div><span className="billing-pdf-count">{selected.length} selected</span></div>
 <div className="billing-pdf-mode"><label><input type="radio" checked={mode==="IMAGE"} onChange={()=>setMode("IMAGE")}/> Signature image (PNG/JPG)</label><label><input type="radio" checked={mode==="DSC"} onChange={()=>setMode("DSC")}/> Certificate-based DSC</label></div>
 {mode==="IMAGE"?<div className="dse-editor">
   <div className="dse-upload-row"><label className="dse-upload-control"><ImagePlus size={17}/><span>{signatureName||"Upload authorised signature (PNG or JPG)"}</span><input type="file" accept="image/png,image/jpeg" onChange={e=>readSignature(e.target.files?.[0])}/></label><span className="dse-help">Upload a clear signature image with a transparent or white background.</span></div>
   <div className="dse-editor-grid">
    <div className="dse-preview-column"><div className="dse-preview-heading"><b>Invoice placement preview</b><span>Fixed position above Authorised Signatory</span></div>
     <div className="dse-paper dse-invoice-preview" ref={previewRef}
      onPointerMove={moveStampDrag} onPointerUp={endStampDrag} onPointerCancel={endStampDrag}
      onDragOver={e=>e.preventDefault()} onDrop={dropSignatureFile}>
      <div className="dse-inv-header">
       <div className="dse-inv-firm"><b>B. S. Shah &amp; Co.</b><strong>Chartered Accountants</strong><span>203, Crystal Tower,</span><span>75, Gundavali Road No.3,</span><span>Off. Sir M.V. Road, Andheri (East),</span><span>Mumbai - 400 069.</span></div>
       <div className="dse-inv-contact">{[["Telephones","40028484/85/86"],["Email","cam@bsshahco.com"],["PAN","AABFB1009R"],["GSTIN.","27AABFB1009R1ZG"],["MSME No.","UDYAM-MH-18-0156852"],["SAC","998231 Corporate Tax consultancy"]].map(([k,v])=><div key={k}><b>{k}</b><span>: {v}</span></div>)}</div>
      </div>
      <div className="dse-inv-title">T A X&nbsp; I N V O I C E</div>
      <div className="dse-inv-meta">
       <div><b className="dse-inv-no">INV. No. : {previewBill.referenceNo||"—"}</b><u>Bill To</u><strong>M/s. {previewClient.name||"Client Name"}</strong>{previewAddress.slice(0,4).map((a,i)=><span key={i}>{a}</span>)}<span>PAN : {previewClient.panNo||"—"}</span><span>GSTIN : {previewClient.gstNo||"—"}</span></div>
       <div className="dse-inv-meta-right"><p><b>Invoice Date</b><span>: {date(previewBill.transactionDate)}</span></p><p><b>Payment Due Date</b><span>: {previewBill.paymentDue||"Immediate"}</span></p><p><b>Place of Supply &amp; State</b><span>: {previewBill.placeOfSupply||"Maharashtra"}</span></p><p><b>State Code</b><span>: {(previewClient.gstNo||"").slice(0,2)||"27"}</span></p><p><b>Purchase Order No.</b><span>: {previewBill.poNumber||"—"}</span></p><p><b>Purchase Order Date</b><span>: {date(previewBill.poDate)||"—"}</span></p></div>
      </div>
      <div className="dse-inv-body">
       <div className="dse-inv-description"><b>Being Our Charges for Professional Services rendered in connection with :-</b><p>{previewDescription}</p></div>
       <div className="dse-inv-amount-head">RUPEES</div><div className="dse-inv-service-amount">{previewMoney(previewService)}</div>
       <div className="dse-inv-summary"><div><b>+ Out of Pocket Expenses</b><span>{previewMoney(previewPocket)}</span></div><div><b>Total Value</b><span>{previewMoney(previewTaxable)}</span></div>{previewTaxRows.map((t,i)=><div key={i}><b>+ {String(t.name||"GST").toUpperCase()} <small>{Number(t.rate||0).toFixed(2)} %</small></b><span>{previewMoney(t.amount)}</span></div>)}<div className="dse-inv-total"><b>Total Tax</b><span>{previewMoney(previewTax)}</span></div><div><b>Tax subject to Reverse Charge</b><span>Nil</span></div><div className="dse-inv-grand"><b>Total Invoice Amount</b><span>{previewMoney(previewTotal)}</span></div></div>
      </div>
      <div className="dse-inv-words">RUPEES {previewTotal.toLocaleString("en-IN",{maximumFractionDigits:0})} ONLY</div>
      <div className="dse-inv-footer"><div className="dse-inv-bank"><b>Our Bank Details :</b><span>Bank Name : &nbsp; HDFC Bank <em>Branch : &nbsp; Andheri (E)</em></span><span>Account No. : &nbsp; 00862020000449 <em>IFSC Code : &nbsp; HDFC0000086</em></span></div><div className="dse-inv-authorise"><b>For B. S. Shah &amp; Co.</b><i>Chartered Accountants</i><div className="dse-inv-signature" aria-label="DSE placement area"></div><strong>Authorised Signatory</strong></div></div>
      <div className="dse-inv-eoe">E. &amp; O. E.</div>
      {signature&&<img className="dse-draggable-stamp" src={signature.previewUrl} alt="Drag digital signature stamp to position" draggable="false"
       onPointerDown={beginStampDrag}
       style={{left:`${placement.x}%`,top:`${placement.y}%`,width:`${Math.max(40,Math.min(140,Number(placement.width)||60))}px`}}/>}
     </div><p className="dse-preview-note">Upload a DSE image or drop it directly onto the invoice, then drag the stamp to the required position. The same placement is applied to every selected PDF.</p>
    </div>
    <div className="dse-controls"><div className="dse-fixed-position"><b>Signature placement</b><p>Upload or drop your DSE image, then drag it anywhere on the invoice preview. The final PDF uses the same position.</p></div>
     <div className="dse-size-control"><label htmlFor="dse-signature-width"><span>Signature size</span><span className="dse-size-value"><input id="dse-signature-width" type="number" min="40" max="140" step="1" value={Math.round(placement.width)} onChange={e=>{const value=Number(e.target.value);if(Number.isFinite(value))setPlacement(p=>({...p,width:Math.max(40,Math.min(140,value))}));}}/> <b>px</b></span></label><input aria-label="Adjust signature size" type="range" min="40" max="140" value={placement.width} onChange={e=>setPlacement(p=>({...p,width:Number(e.target.value)}))}/><small>Enter an exact size in pixels or use the slider. Drag the DSE stamp on the invoice preview to position it. Adjust its width here; height scales proportionally.</small><button type="button" className="secondary-button" onClick={()=>setPlacement(p=>({...p,x:75,y:92}))}>Reset position</button></div>
     <div className="dse-selected-info"><ShieldCheck size={17}/><span>If a signature image is uploaded, it will be applied to all <b>{selected.length} selected bills</b>. Otherwise, bills are downloaded unsigned.</span></div>
    </div>
   </div>
  </div>:<div className="billing-pdf-dsc-note"><ShieldCheck size={20}/><div><b>Certificate-based signing requires a configured trusted signing service.</b><p>Do not upload a private-key certificate into this browser-only workflow. The current project does not include a secure PKCS#12 signing service, so certificate-based signing is not enabled yet. Once the organisation's approved signing service is configured, this option can call it without exposing the private key.</p><label>Certificate file (.p12 / .pfx) <input type="file" accept=".p12,.pfx" onChange={e=>setCertName(e.target.files?.[0]?.name||"")}/></label>{certName&&<small>Selected locally: {certName} — not uploaded or used for signing.</small>}</div></div>}
 </section>
 {error&&<div className="error-message">{error}</div>}
 <footer className="billing-pdf-actions"><span>{selected.length} bill(s) + {selectedMerged.length} merged PDF(s) selected · DSE is optional</span><button className="primary-button" disabled={(!selected.length&&!selectedMerged.length)||busy} onClick={download}><Download size={16}/>{busy?"Preparing combined download…":"Download bills + merged PDFs (ZIP)"}</button></footer>
 </div>;
}
