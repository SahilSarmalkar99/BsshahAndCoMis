import {useEffect,useMemo,useRef,useState} from "react";
import {PDFDocument,StandardFonts,rgb} from "pdf-lib";
import {CalendarDays,Download,FileSignature,Search,ShieldCheck,ImagePlus,RefreshCw,CheckSquare,Square} from "lucide-react";
import api from "../services/api";
import {useAuth} from "../context/AuthContext";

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
 const pdf=await PDFDocument.create(),page=pdf.addPage([595.28,841.89]);
 const font=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold),italic=await pdf.embedFont(StandardFonts.HelveticaOblique);
 const black=rgb(.05,.05,.05),gray=rgb(.3,.3,.3),client=bill.client||{},assignment=bill.assignment||{};
 const text=(v,x,y,size=7.5,f=font)=>{const t=String(v??"").replace(/[^\x20-\x7E]/g," ");if(t)page.drawText(t,{x,y,size,font:f,color:black,maxWidth:500,lineHeight:size*1.3});};
 const rule=(x1,y1,x2,y2,w=.55)=>page.drawLine({start:{x:x1,y:y1},end:{x:x2,y:y2},thickness:w,color:black});
 const money=v=>Number(v||0).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
 const dt=v=>v?new Date(v).toLocaleDateString("en-GB"):"";
 const service=Number((bill.billingLines||[]).reduce((a,l)=>a+Number(l.amount||0),0)||bill.amount||0),pocket=Number(bill.outOfPocketExpense||0),taxable=Number(bill.taxableAmount||service+pocket);
 const taxes=Array.isArray(bill.taxBreakdown)?bill.taxBreakdown:[{name:"CGST",rate:Number(bill.gstRate||18)/2,amount:taxable*Number(bill.gstRate||18)/200},{name:"SGST",rate:Number(bill.gstRate||18)/2,amount:taxable*Number(bill.gstRate||18)/200}].filter(t=>t.amount);
 const totalTax=taxes.reduce((a,t)=>a+Number(t.amount||0),0),total=Number(bill.amountReceivable||bill.netAmount||taxable+totalTax);
 const desc=String(bill.narration||bill.sacDescription||(bill.billingLines||[]).map(x=>x.workDetails).filter(Boolean).join("; ")||"Professional services rendered");
 const assignDate=assignment.transactionDate||assignment.scheduledDate||bill.fromDate||bill.transactionDate;
 const filename=[bill.referenceNo,assignment.assessmentYear||bill.assessmentYear,client.name,assignment.assignmentType||assignment.title||bill.title,dt(assignDate).replaceAll("/","-")].map(safe).join("-");
 // Existing B. S. Shah & Co. tax invoice header and two-column contact block.
 text("B. S. Shah & Co.",42,800,14,bold);text("Chartered Accountants",42,788,8,italic);
 ["203, Crystal Tower,","75, Gundavali Road No.3,","Off. Sir M.V. Road, Andheri (East),","Mumbai - 400 069."].forEach((v,i)=>text(v,42,776-i*10,7.2));
 [["Telephones","40028484/85/86"],["Email","cam@bsshahco.com"],["PAN","AABFB1009R"],["GSTIN.","27AABFB1009R1ZG"],["MSME No.","UDYAM-MH-18-0156852"],["SAC","998231  Corporate Tax consultancy"]].forEach((v,i)=>{text(v[0],315,800-i*11,7,bold);text(":  "+v[1],370,800-i*11,7);});
 text("T A X   I N V O I C E",218,716,11,bold);rule(218,713,376,713,.8);
 text(`INV. No. :  ${bill.referenceNo||""}`,42,687,8,italic);
 text("Bill To",42,656,7.5,bold);rule(42,654,66,654,.4);text(`M/s. ${client.name||""}`,42,642,7.5,bold);
 let ay=630;String(client.address||"").split(/\r?\n/).filter(Boolean).forEach(v=>{text(v,42,ay,7);ay-=9;});
 text(`PAN : ${client.panNo||""}`,42,ay-2,6.8);text(`GSTIN : ${client.gstNo||""}`,42,ay-12,6.8);
 [["Invoice Date",dt(bill.transactionDate)],["Payment Due Date",bill.paymentDue||"Immediate"],["Place of Supply & State",bill.placeOfSupply||client.state?.name||"Maharashtra"],["State Code",(client.gstNo||"").slice(0,2)||"27"],["Purchase Order No.",bill.poNumber||""],["Purchase Order Date",dt(bill.poDate)]].forEach((v,i)=>{let y=687-i*13-(i>3?7:0);text(v[0],330,y,7,bold);text(":",430,y,7);text(v[1],440,y,7);});
 // Large bordered service table, with right-aligned RUPEES column as in the established invoice.
 const top=584,bottom=205,left=42,right=553,split=482;rule(left,top,right,top,.8);rule(left,bottom,right,bottom,.8);rule(left,top,left,bottom,.8);rule(split,top,split,bottom,.8);rule(right,top,right,bottom,.8);
 text("Being Our Charges for Professional Services rendered in connection with :-",51,top-14,7.2,bold);
 const tokens=desc.split(/\s+/);let lines=[],lineText="";for(const token of tokens){let next=lineText?lineText+" "+token:token;if(next.length>105){lines.push(lineText);lineText=token;}else lineText=next;}if(lineText)lines.push(lineText);
 lines.slice(0,22).forEach((v,i)=>text(v,52,top-29-i*10,7));
 text("RUPEES",489,top-14,7,bold);text(money(service),490,top-33,7);
 const summary=[["+ Out of Pocket Expenses",pocket],["Total Value",taxable],...taxes.map(t=>[`+ ${String(t.name||"GST").toUpperCase()}  ${Number(t.rate||0).toFixed(2)}%`,Number(t.amount||0)]),["Total Tax",totalTax],["Tax subject to Reverse Charge","Nil"],["Total Invoice Amount",total]];
 const step=12.5,base=bottom+summary.length*step+5;summary.forEach((r,i)=>{let y=base-i*step;rule(left,y-4,right,y-4,.3);text(r[0],330,y,7,i===summary.length-1?bold:font);text(typeof r[1]==="number"?money(r[1]):r[1],490,y,7,i===summary.length-1?bold:font);});
 text(`RUPEES ${Math.floor(total).toLocaleString("en-IN")} ONLY`,42,184,7.2,bold);
 // Existing bank footer and right-side authorised signatory block.
 const by=163;rule(42,by,365,by,.7);rule(42,by-53,365,by-53,.7);rule(42,by,42,by-53,.7);rule(365,by,365,by-53,.7);
 text("Our Bank Details :",47,by-12,7,bold);text("Bank Name :  HDFC Bank",47,by-25,6.8);text("Branch :  Andheri (E)",235,by-25,6.8);text("Account No. :  00862020000449",47,by-38,6.8);text("IFSC Code :  HDFC0000086",235,by-38,6.8);text("E. & O. E.",42,by-67,6.5);
 text("For B. S. Shah & Co.",405,by-7,7.2,bold);text("Chartered Accountants",420,by-18,6.5,italic);
 // DSE goes in the reserved signature whitespace, directly ABOVE (not over) the label.
 if(signature){const img=signature.type==="image/png"?await pdf.embedPng(signature.bytes):await pdf.embedJpg(signature.bytes);const maxW=95,maxH=29,scale=Math.min(maxW/img.width,maxH/img.height);const w=img.width*scale,h=img.height*scale;page.drawImage(img,{x:548-w,y:by-18-8-h,width:w,height:h});}
 text("Authorised Signatory",438,by-61,7,bold);
 return {bytes:await pdf.save(),filename};
}
export default function BillingPdfGenerationPage(){
 const {user}=useAuth();const previewRef=useRef(null);const [bills,setBills]=useState([]),[loading,setLoading]=useState(true),[error,setError]=useState(""),[from,setFrom]=useState(today()),[to,setTo]=useState(today()),[search,setSearch]=useState(""),[selected,setSelected]=useState([]),[busy,setBusy]=useState(false),[mode,setMode]=useState("IMAGE"),[signature,setSignature]=useState(null),[signatureName,setSignatureName]=useState(""),[placement,setPlacement]=useState({x:68,y:20,width:100});
 const load=async()=>{setLoading(true);setError("");try{const r=await api.get("/transactions/billing",{params:{status:"ALL",limit:200}});setBills(r.data.data||[]);}catch(e){setError(e.response?.data?.message||"Unable to load billing records.");}finally{setLoading(false);}};
 useEffect(()=>{load();},[]);
 const visible=useMemo(()=>bills.filter(b=>{const d=new Date(b.transactionDate||b.createdAt).toISOString().slice(0,10);const c=b.client?.name||"",a=b.assignment?.assignmentType||b.assignment?.title||b.title||"";return d>=from&&d<=to&&(!search||`${b.referenceNo} ${c} ${a}`.toLowerCase().includes(search.toLowerCase()));}),[bills,from,to,search]);
 const toggle=id=>setSelected(v=>v.includes(id)?v.filter(x=>x!==id):[...v,id]);
 const selectAll=()=>setSelected(visible.every(b=>selected.includes(b._id))?selected.filter(id=>!visible.some(b=>b._id===id)):[...new Set([...selected,...visible.map(b=>b._id)])]);
 const readSignature=async file=>{if(!file)return;if(!["image/png","image/jpeg"].includes(file.type)){setError("Signature image must be PNG or JPG.");return;}setSignature({type:file.type,bytes:new Uint8Array(await file.arrayBuffer()),previewUrl:URL.createObjectURL(file)});setSignatureName(file.name);setError("");};
 const download=async()=>{const chosen=bills.filter(b=>selected.includes(b._id));if(!chosen.length)return;setBusy(true);setError("");try{const output=[];for(const b of chosen){const p=await makeInvoicePdf(b,mode==="IMAGE"?signature:null,placement);output.push({name:`${p.filename}${mode==="IMAGE"&&signature?"-Signed":""}.pdf`,bytes:p.bytes});}const blob=zipFiles(output),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=`Billing-PDFs-${from}-to-${to}${mode==="IMAGE"&&signature?"-Signed":""}.zip`;a.click();URL.revokeObjectURL(url);}catch(e){setError(e.message||"Unable to generate PDFs.");}finally{setBusy(false);}};
 const [certName,setCertName]=useState("");
 return <div className="billing-pdf-page"><header className="billing-pdf-header"><div><span>FINANCE / CLIENT BILLING</span><h1>Billing PDF Generation</h1><p>Find invoices by date, select the required bills and download them together.</p></div><button className="secondary-button" onClick={load}><RefreshCw size={15}/> Refresh</button></header>
 <section className="billing-pdf-filters"><label>From date<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>To date<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label><label className="billing-pdf-search">Search<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Invoice, client or assignment"/></label><button className="secondary-button" onClick={()=>{setFrom(today());setTo(today());setSearch("");}}>Today</button></section>
 <section className="billing-pdf-list"><div className="billing-pdf-list-head"><div><h2>Invoices</h2><p>{visible.length} invoice(s) in selected date range · Today is the default view</p></div><button className="secondary-button" onClick={selectAll}>{visible.length&&visible.every(b=>selected.includes(b._id))?"Clear visible":"Select all visible"}</button></div>
 {loading?<div className="billing-pdf-empty">Loading invoices…</div>:visible.length?<div className="billing-pdf-table-wrap"><table><thead><tr><th></th><th>Invoice No.</th><th>Date</th><th>Client</th><th>Assignment</th><th>AY</th><th>Net Amount</th></tr></thead><tbody>{visible.map(b=><tr key={b._id}><td><input type="checkbox" checked={selected.includes(b._id)} onChange={()=>toggle(b._id)}/></td><td><b>{b.referenceNo}</b></td><td>{date(b.transactionDate)}</td><td>{b.client?.name||"—"}</td><td>{b.assignment?.assignmentType||b.assignment?.title||b.title||"—"}</td><td>{b.assignment?.assessmentYear||b.assessmentYear||"—"}</td><td>₹{money(b.netAmount??b.amountReceivable??b.amount)}</td></tr>)}</tbody></table></div>:<div className="billing-pdf-empty">No invoices found for this date range.</div>}
 </section>
 <section className="billing-pdf-sign"><div className="billing-pdf-list-head"><div><h2>Digital Signature / DSE</h2><p>Choose a signature method for the selected invoice PDFs.</p></div><span className="billing-pdf-count">{selected.length} selected</span></div>
 <div className="billing-pdf-mode"><label><input type="radio" checked={mode==="IMAGE"} onChange={()=>setMode("IMAGE")}/> Signature image (PNG/JPG)</label><label><input type="radio" checked={mode==="DSC"} onChange={()=>setMode("DSC")}/> Certificate-based DSC</label></div>
 {mode==="IMAGE"?<div className="dse-editor">
   <div className="dse-upload-row"><label className="dse-upload-control"><ImagePlus size={17}/><span>{signatureName||"Upload authorised signature (PNG or JPG)"}</span><input type="file" accept="image/png,image/jpeg" onChange={e=>readSignature(e.target.files?.[0])}/></label><span className="dse-help">Upload a clear signature image with a transparent or white background.</span></div>
   <div className="dse-editor-grid">
    <div className="dse-preview-column"><div className="dse-preview-heading"><b>Invoice placement preview</b><span>Drag the signature to position it</span></div>
     <div className="dse-paper" ref={previewRef} onPointerMove={e=>{if(e.buttons!==1||!signature)return;const r=previewRef.current.getBoundingClientRect();const px=(e.clientX-r.left)/r.width*595;const py=(r.bottom-e.clientY)/r.height*842;setPlacement(p=>({...p,x:Math.max(0,Math.min(90,(px-42)/511*100)),y:Math.max(0,Math.min(100,(py-40)/70*100))}));}}>
      <div className="dse-paper-brand">B. S. SHAH &amp; CO.</div><div className="dse-paper-sub">CHARTERED ACCOUNTANTS</div><div className="dse-paper-rule"/>
      <div className="dse-paper-title">TAX INVOICE</div><div className="dse-paper-lines"><span>Invoice No. : INV/2026/001</span><span>Invoice Date : 16/12/2026</span><span>Bill To : Client Name</span></div>
      <div className="dse-paper-table"><b>Description</b><b>Amount (INR)</b><i>Professional services</i><i>25,000.00</i><i>Out of pocket expenses</i><i>1,500.00</i><i>GST</i><i>4,770.00</i><strong>Net Amount</strong><strong>31,270.00</strong></div>
      <div className="dse-paper-sign-zone"><span>For B. S. Shah &amp; Co.</span><div className="dse-sign-drop" style={{left:`${Math.min(553-placement.width,42+placement.x/100*511)/595*100}%`,bottom:`${(40+placement.y/100*70)/842*100}%`,width:`${placement.width/595*100}%`}} onPointerDown={e=>{if(!signature)return;e.currentTarget.setPointerCapture(e.pointerId);}}>{signature?<img src={signature.previewUrl} alt="Signature preview" draggable="false"/>:<span>Signature will appear here</span>}</div><b>Authorised Signatory</b></div>
     </div><p className="dse-preview-note">Illustrative preview only. Your selected invoice data and signature will be used in the generated PDF.</p>
    </div>
    <div className="dse-controls"><div><b>1. Choose a position</b><p>Select a suggested location, then fine-tune by dragging the signature on the preview.</p><div className="dse-presets"><button type="button" onClick={()=>setPlacement(p=>({...p,x:68,y:20}))}>Bottom-right</button><button type="button" onClick={()=>setPlacement(p=>({...p,x:4,y:20}))}>Bottom-left</button><button type="button" onClick={()=>setPlacement(p=>({...p,x:58,y:62}))}>Above signatory</button></div></div>
     <div className="dse-size-control"><label><span>2. Signature size</span><b>{Math.round(placement.width)} px</b></label><input type="range" min="55" max="155" value={placement.width} onChange={e=>setPlacement(p=>({...p,width:Number(e.target.value)}))}/><small>Height adjusts automatically to keep the signature proportional.</small></div>
     <div className="dse-selected-info"><ShieldCheck size={17}/><span>This placement will be applied consistently to all <b>{selected.length} selected invoices</b>.</span></div>
    </div>
   </div>
  </div>:<div className="billing-pdf-dsc-note"><ShieldCheck size={20}/><div><b>Certificate-based signing requires a configured trusted signing service.</b><p>Do not upload a private-key certificate into this browser-only workflow. The current project does not include a secure PKCS#12 signing service, so certificate-based signing is not enabled yet. Once the organisation's approved signing service is configured, this option can call it without exposing the private key.</p><label>Certificate file (.p12 / .pfx) <input type="file" accept=".p12,.pfx" onChange={e=>setCertName(e.target.files?.[0]?.name||"")}/></label>{certName&&<small>Selected locally: {certName} — not uploaded or used for signing.</small>}</div></div>}
 </section>
 {error&&<div className="error-message">{error}</div>}
 <footer className="billing-pdf-actions"><span>{selected.length} selected · ZIP contains one PDF per invoice</span><button className="primary-button" disabled={!selected.length||busy||(mode==="IMAGE"&&!signature)||(mode==="DSC")} onClick={download}><Download size={16}/>{busy?"Generating PDFs…":mode==="DSC"?"DSC signing not configured":"Download selected PDFs (ZIP)"}</button></footer>
 </div>;
}
