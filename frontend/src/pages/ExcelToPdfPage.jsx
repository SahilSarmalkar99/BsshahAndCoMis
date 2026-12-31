import {useMemo,useRef,useState} from "react";
import {FileSpreadsheet,FileText,Upload,Download,Eye,Settings2,CheckCircle2,AlertCircle,Trash2} from "lucide-react";
import {PDFDocument,StandardFonts,rgb} from "pdf-lib";
import * as XLSX from "xlsx";

const fmt=v=>{
 if(v===null||v===undefined)return "";
 if(v instanceof Date)return v.toLocaleDateString("en-IN");
 if(typeof v==="number"&&Number.isFinite(v))return String(v);
 if(typeof v==="object")return JSON.stringify(v);
 return String(v);
};
const safeName=v=>String(v||"Workbook").replace(/[\\/:*?"<>|]+/g,"-").trim().slice(0,90)||"Workbook";
const A4={portrait:[595.28,841.89],landscape:[841.89,595.28]};

export default function ExcelToPdfPage(){
 const inputRef=useRef(null);
 const bulkInputRef=useRef(null);
 const [bulkFiles,setBulkFiles]=useState([]),[bulkBusy,setBulkBusy]=useState(false),[bulkResults,setBulkResults]=useState([]);
 const [workbook,setWorkbook]=useState(null),[fileName,setFileName]=useState(""),[activeSheet,setActiveSheet]=useState(0);
 const [fileEdits,setFileEdits]=useState({});
 const [orientation,setOrientation]=useState("AUTO"),[paper,setPaper]=useState("A4"),[fontSize,setFontSize]=useState(8),[margin,setMargin]=useState(28);
 const [repeatHeader,setRepeatHeader]=useState(true),[showGrid,setShowGrid]=useState(true),[fitWidth,setFitWidth]=useState(true);
 const [selectedColumns,setSelectedColumns]=useState({}),[selectedRows,setSelectedRows]=useState({});
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[success,setSuccess]=useState("");

 const sheets=useMemo(()=>workbook?.SheetNames.map(name=>{
  const ws=workbook.Sheets[name];
  const rows=XLSX.utils.sheet_to_json(ws,{header:1,raw:false,defval:""});
  const range=ws["!ref"]?XLSX.utils.decode_range(ws["!ref"]):{s:{r:0,c:0},e:{r:0,c:0}};
  const cols=Math.max(1,range.e.c-range.s.c+1);
  return {name,rows:rows.filter(row=>row.some(v=>String(v??"").trim()!=="")),cols,source:ws};
 })||[],[workbook]);
 const current=sheets[activeSheet];
 const currentSelected=selectedColumns[current?.name]||current?.rows[0]?.map((_,i)=>i)||[];
 const previewRows=current?.rows.slice(0,12).map(row=>currentSelected.map(i=>row[i]))||[];
 const currentHeaderIndex=current?.rows.findIndex(row=>{
  const labels=row.map(v=>fmt(v).trim().toLowerCase());
  return labels.some(v=>v==="date")&&labels.some(v=>v.includes("particular"))&&labels.some(v=>v==="time"||v.includes("time invested")||v.includes("hours"));
 }) ?? 0;
 const setSheetColumns=(sheetName,next)=>setSelectedColumns(prev=>({...prev,[sheetName]:next}));
 const toggleColumn=(sheetName,index,checked)=>{
  const sheet=sheets.find(x=>x.name===sheetName);if(!sheet)return;
  const all=sheet.rows[0]?.map((_,i)=>i)||[];
  const existing=selectedColumns[sheetName]||all;
  setSheetColumns(sheetName,checked?[...existing,index].sort((a,b)=>a-b):existing.filter(i=>i!==index));
 };

 const saveCurrentEditor=()=>{
  if(!workbook||!fileName)return;
  setFileEdits(prev=>({...prev,[fileName]:{
   selectedColumns,selectedRows,orientation,paper,fontSize,margin,repeatHeader,showGrid,fitWidth
  }}));
 };
 const loadFile=async file=>{
  if(!file)return;
  saveCurrentEditor();
  setError("");setSuccess("");
  const ext=file.name.split(".").pop().toLowerCase();
  if(!["xlsx","xls","xlsm","xlsb","ods"].includes(ext)){setError("Please upload an Excel workbook (.xlsx, .xls, .xlsm or .ods).");return;}
  try{
   const bytes=await file.arrayBuffer();
   const wb=XLSX.read(bytes,{type:"array",cellDates:true,raw:false});
   if(!wb.SheetNames.length)throw new Error("The workbook does not contain any worksheets.");
   setWorkbook(wb);setFileName(file.name);setActiveSheet(0);
   const columnSelection={},rowSelection={};
   wb.SheetNames.forEach(name=>{
    const rows=XLSX.utils.sheet_to_json(wb.Sheets[name],{header:1,raw:false,defval:""}).filter(row=>row.some(v=>String(v??"").trim()!==""));
    const header=rows[0]||[];
    columnSelection[name]=header.map((_,i)=>i);
    rowSelection[name]=rows.map(()=>true);
   });
   const saved=fileEdits[file.name];
   setSelectedColumns(saved?.selectedColumns||columnSelection);
   setSelectedRows(saved?.selectedRows||rowSelection);
   setOrientation(saved?.orientation||"AUTO");
   setPaper(saved?.paper||"A4");
   setFontSize(saved?.fontSize??8);
   setMargin(saved?.margin??28);
   setRepeatHeader(saved?.repeatHeader??true);
   setShowGrid(saved?.showGrid??true);
   setFitWidth(saved?.fitWidth??true);
  }catch(e){setWorkbook(null);setFileName("");setError(e.message||"Unable to read this workbook.");}
 };
 const generateBulk=async()=>{
  if(!bulkFiles.length||bulkBusy)return;
  setBulkBusy(true);setBulkResults([]);setError("");setSuccess("");
  const results=[];
  for(const file of bulkFiles){
   try{
    const ext=file.name.split(".").pop().toLowerCase();
    if(!["xlsx","xls","xlsm","xlsb","ods"].includes(ext))throw new Error("Unsupported Excel format");
    const wb=XLSX.read(await file.arrayBuffer(),{type:"array",cellDates:true,raw:false});
    const pdf=await PDFDocument.create();
    const font=await pdf.embedFont(StandardFonts.Helvetica);
    const bold=await pdf.embedFont(StandardFonts.HelveticaBold);
    for(const sheetName of wb.SheetNames){
     const ws=wb.Sheets[sheetName];
     const rows=XLSX.utils.sheet_to_json(ws,{header:1,raw:false,defval:""}).filter(row=>row.some(v=>String(v??"").trim()!==""));
     if(!rows.length)continue;
     const colCount=Math.max(1,...rows.map(row=>row.length));
     const orient=orientation==="AUTO"?(colCount>6?"landscape":"portrait"):orientation.toLowerCase();
     const [pw,ph]=paper==="A4"?A4[orient]:(orient==="landscape"?[792,612]:[612,792]);
     const pageW=orient==="landscape"?Math.max(pw,ph):Math.min(pw,ph),pageH=orient==="landscape"?Math.min(pw,ph):Math.max(pw,ph);
     const m=Math.max(16,Math.min(56,Number(margin)||28)),fs=Math.max(6,Math.min(12,Number(fontSize)||8));
     const widths=Array.from({length:colCount},(_,c)=>Math.max(36,Math.min(180,Math.max(...rows.map(r=>fmt(r[c]).length),8)*fs*.52+10)));
     const scale=fitWidth?Math.min(1,(pageW-2*m)/widths.reduce((a,b)=>a+b,0)):1;
     const cw=widths.map(w=>w*scale),totalW=cw.reduce((a,b)=>a+b,0),fontSizeOut=Math.max(4,fs*scale);
     let page,y;
     const addPage=()=>{
      page=pdf.addPage([pageW,pageH]);y=pageH-m;
      page.drawText(sheetName.slice(0,100),{x:m,y:y-12,size:Math.min(14,fontSizeOut+3),font:bold});
      y-=28;
      if(repeatHeader&&rows[0])drawRow(rows[0],true);
     };
     const drawRow=(row,isHeader=false)=>{
      const h=Math.max(18,fontSizeOut*2+8);
      if(y-h<m){addPage();}
      if(showGrid)page.drawRectangle({x:m,y:y-h,width:totalW,height:h,borderColor:rgb(.75,.78,.82),borderWidth:.4,color:isHeader?rgb(.91,.93,.96):rgb(1,1,1)});
      let x=m;
      for(let c=0;c<colCount;c++){
       const value=fmt(row[c]).replace(/[\\r\\n]+/g," ").slice(0,120);
       if(value)page.drawText(value,{x:x+3,y:y-h/2+2,size:fontSizeOut,font:isHeader?bold:font,color:rgb(.12,.14,.18),maxWidth:Math.max(4,cw[c]-6)});
       if(showGrid&&c>0)page.drawLine({start:{x,y},end:{x,y:y-h},color:rgb(.78,.8,.83),thickness:.35});
       x+=cw[c];
      }
      y-=h;
     };
     addPage();
     for(let r=repeatHeader?1:0;r<rows.length;r++)drawRow(rows[r],false);
    }
    if(!pdf.getPageCount())throw new Error("Workbook has no populated worksheet data");
    const blob=new Blob([await pdf.save()],{type:"application/pdf"});
    const url=URL.createObjectURL(blob),a=document.createElement("a");
    a.href=url;a.download=`${safeName(file.name.replace(/\\.[^.]+$/,""))}.pdf`;
    document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
    results.push({name:file.name,ok:true,message:"PDF downloaded"});
   }catch(err){results.push({name:file.name,ok:false,message:err.message||"Conversion failed"});}
   setBulkResults([...results]);
  }
  const failed=results.filter(r=>!r.ok).length;
  setSuccess(`Bulk Excel conversion finished: ${results.length-failed}/${results.length} successful. ${failed?`${failed} failed; other workbooks continued.`:""}`);
  setBulkBusy(false);
 };

 const generate=async()=>{
  if(!workbook)return;
  setBusy(true);setError("");setSuccess("");
  try{
   const pdf=await PDFDocument.create();
   const font=await pdf.embedFont(StandardFonts.Helvetica);
   const bold=await pdf.embedFont(StandardFonts.HelveticaBold);
   const pageMargin=Math.max(16,Math.min(56,Number(margin)||28));
   const baseFont=Math.max(6,Math.min(12,Number(fontSize)||8));
   // Export only the worksheet currently selected in the worksheet tabs.
   const active = sheets[activeSheet];
   const sheetsToExport = active ? [active].map(sheet=>{
    const selected=selectedColumns[sheet.name]||sheet.rows[0]?.map((_,i)=>i)||[];
    const rowFlags=selectedRows[sheet.name]||sheet.rows.map(()=>true);
    const detectedHeader=sheet.rows.findIndex(candidate=>{
     const labels=candidate.map(v=>fmt(v).trim().toLowerCase());
     return labels.some(v=>v==="date")&&labels.some(v=>v.includes("particular"))&&labels.some(v=>v==="time"||v.includes("time invested")||v.includes("hours"));
    });
    const fixedHeaderIndex=detectedHeader>=0?detectedHeader:0;
    const retainedRows=sheet.rows.filter((row,index)=>rowFlags[index]!==false || index===fixedHeaderIndex);
    return {...sheet,selectedColumns:selected,rows:retainedRows.map(row=>selected.map(i=>row[i]))};
   }).filter(sheet=>sheet.rows.length&&sheet.selectedColumns.length) : [];
   if(!sheetsToExport.length)throw new Error("Select at least one worksheet column before converting.");
   for(const sheet of sheetsToExport){
    // Reproduce the supplied client timesheet PDF layout: company heading,
    // bold report title, Date / Particulars / Time invested table and total.
    const norm = value => fmt(value).trim().toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
    const headerIndex = sheet.rows.findIndex(row => {
     const labels=row.map(norm);
     return labels.some(v=>v==="date") &&
      labels.some(v=>v.includes("particular")) &&
      labels.some(v=>v==="time" || v.includes("time invested") || v.includes("hours"));
    });
    if(headerIndex>=0){
     const header=sheet.rows[headerIndex].map(norm);
     const dateCol=header.findIndex(v=>v==="date");
     const particularsCol=header.findIndex(v=>v.includes("particular"));
     const timeCol=header.findIndex(v=>v==="time"||v.includes("time invested")||v.includes("hours"));
     const meta=sheet.rows.slice(0,headerIndex).flat().map(v=>fmt(v).trim()).filter(Boolean)
      // Exclude merger/status annotations from the generated timesheet heading.
      .filter(v=>!(/\bnow\b/i.test(v) && /ask\s+investment\s+managers\s+limited/i.test(v)));
     const company=meta[0]||"";
     const reportTitle=meta.slice(1).join(" ").replace(/\s+/g," ").trim()||sheet.name;
     const bodyRows=sheet.rows.slice(headerIndex+1).filter(row=>
      fmt(row[dateCol]).trim()||
      fmt(row[particularsCol]).trim()||
      fmt(row[timeCol]).trim()
     );
     // Keep any existing Total Time row out of the body and render it once,
     // after the final particulars row at the bottom of the table.
     const isTotalRow=row=>row.some(cell=>/total\s*time\s*spent?/i.test(fmt(cell).trim()));
     const existingTotalRow=bodyRows.find(isTotalRow);
     // All worksheet content rows, including rows physically located after
     // the source total row, are rendered first. The total is drawn once last.
     const dataRows=bodyRows.filter(row=>{
      if(isTotalRow(row)) return false;
      const rowText=row.map(cell=>fmt(cell)).join(" ").replace(/\\s+/g," ").trim().toLowerCase();
      // Exclude the specific trailing note that should not appear in the PDF.
      return !rowText.includes("pursuance with staff regarding ay 2006-07 oge processing");
     });
     const pageW=595.28,pageH=841.89,left=15,right=15,tableW=pageW-left-right;
     const widths=[64,tableW-64-70,70],fs=8.8,lineH=19;
     let page=pdf.addPage([pageW,pageH]),y=pageH-34;
     const wrap=(value,maxW,f=font,size=fs)=>{
      const words=fmt(value).replace(/[\r\n\t]+/g," ").split(/\s+/).filter(Boolean);
      const lines=[];let line="";
      for(const word of words){
       const next=line?`${line} ${word}`:word;
       if(f.widthOfTextAtSize(next,size)<=maxW){line=next;continue;}
       if(line)lines.push(line);
       let part="";
       for(const ch of word){
        if(part&&f.widthOfTextAtSize(part+ch,size)>maxW){lines.push(part);part=ch;}else part+=ch;
       }
       line=part;
      }
      if(line)lines.push(line);
      return lines.length?lines:[""];
     };
     const drawDocumentHeading=()=>{
      if(company)page.drawText(company.toUpperCase(),{x:left,y,size:10.5,font:bold,color:rgb(.05,.05,.05),maxWidth:tableW});
      y-=31;
      page.drawText(reportTitle.toUpperCase(),{x:left,y,size:9.2,font:bold,color:rgb(.05,.05,.05),maxWidth:tableW});
      y-=37;
     };
     const drawTableHeader=()=>{
      const h=69;let x=left;
      const labels=["Date","Particulars","Time invested\n(hh:mm)"];
      labels.forEach((label,i)=>{
       page.drawRectangle({x,y:y-h,width:widths[i],height:h,borderColor:rgb(.05,.05,.05),borderWidth:.75,color:rgb(1,1,1)});
       const lines=label.split("\n");
       const lineGap=14;
       const totalH=lines.length*lineGap;
       lines.forEach((line,j)=>{
        const w=bold.widthOfTextAtSize(line,9);
        page.drawText(line,{x:x+(widths[i]-w)/2,y:y-(h-totalH)/2-9-j*lineGap,size:9,font:bold,color:rgb(.05,.05,.05)});
       });
       x+=widths[i];
      });
      y-=h;
     };
     const drawPageHeading=()=>{
      drawDocumentHeading();
      drawTableHeader();
     };
     const newPage=()=>{
      page=pdf.addPage([pageW,pageH]);y=pageH-34;drawPageHeading();
     };
     drawPageHeading();
     const timeMinutes=value=>{
      const text=fmt(value).trim();
      const match=text.match(/^(\d{1,3}):(\d{2})(?::\d{2})?$/);
      if(match)return Number(match[1])*60+Number(match[2]);
      const number=Number(value);
      return Number.isFinite(number)?Math.round(number*24*60):0;
     };
     let total=0;
     dataRows.forEach(row=>{
      const dateValue=row[dateCol];
      const particulars=fmt(row[particularsCol]).trim();
      const timeValue=row[timeCol];
      total+=timeMinutes(timeValue);
      const dateText=dateValue instanceof Date
       ? dateValue.toLocaleDateString("en-GB",{day:"2-digit",month:"2-digit",year:"numeric"})
       : fmt(dateValue).trim();
      const timeText=fmt(timeValue).trim();
      const dateLines=wrap(dateText,widths[0]-8,font,fs);
      const detailLines=wrap(particulars,widths[1]-9,font,fs);
      const timeLines=wrap(timeText,widths[2]-8,font,fs);
      const rowH=Math.max(35,Math.max(dateLines.length,detailLines.length,timeLines.length)*lineH+12);
      if(y-rowH<42)newPage();
      let x=left;
      const cols=[dateLines,detailLines,timeLines];
      cols.forEach((lines,i)=>{
       page.drawRectangle({x,y:y-rowH,width:widths[i],height:rowH,borderColor:rgb(.05,.05,.05),borderWidth:.7,color:rgb(1,1,1)});
       const blockH=lines.length*lineH;
       const top=y-(rowH-blockH)/2-12;
       lines.forEach((line,j)=>{
        const textWidth=font.widthOfTextAtSize(line,fs);
        // Date and time values are left-aligned with a small cell inset.
        const textX=x+4;
        page.drawText(line,{x:textX,y:top-j*lineH,size:fs,font,color:rgb(.08,.08,.08)});
       });
       x+=widths[i];
      });
      // Reinforce the full row divider and all column dividers so every
      // table cell is visibly separated in the generated PDF.
      page.drawLine({start:{x:left,y},end:{x:left+tableW,y},color:rgb(.05,.05,.05),thickness:.7});
      page.drawLine({start:{x:left,y:y-rowH},end:{x:left+tableW,y:y-rowH},color:rgb(.05,.05,.05),thickness:.7});
      let vx=left;
      page.drawLine({start:{x:vx,y},end:{x:vx,y:y-rowH},color:rgb(.05,.05,.05),thickness:.7});
      widths.forEach(width=>{vx+=width;page.drawLine({start:{x:vx,y},end:{x:vx,y:y-rowH},color:rgb(.05,.05,.05),thickness:.7});});
      y-=rowH;
     });
     const calculatedTotal=`${String(Math.floor(total/60)).padStart(2,"0")}:${String(total%60).padStart(2,"0")}`;
     const suppliedTotal=existingTotalRow?fmt(existingTotalRow[timeCol]).trim():"";
     const totalText=suppliedTotal||calculatedTotal;
     const totalH=27;
     if(y-totalH<42)newPage();
     const totalCells=["","Total Time spent",totalText];
     let x=left;
     totalCells.forEach((value,i)=>{
      page.drawRectangle({x,y:y-totalH,width:widths[i],height:totalH,borderColor:rgb(.05,.05,.05),borderWidth:.75,color:rgb(1,1,1)});
      if(value){
       const f=bold;
       page.drawText(value,{x:x+4,y:y-18,size:fs,font:f,color:rgb(.05,.05,.05)});
      }
      x+=widths[i];
     });
     page.drawLine({start:{x:left,y:y-totalH},end:{x:left+tableW,y:y-totalH},color:rgb(.05,.05,.05),thickness:.8});
     continue;
    }
    const maxLen=sheet.rows.reduce((m,row)=>Math.max(m,row.length),1);
    const orient=orientation==="AUTO"?(maxLen>6?"landscape":"portrait"):orientation.toLowerCase();
    const [pw,ph]=paper==="A4"?A4[orient]:(orient==="landscape"?[792,612]:[612,792]);
    const pageW=orient==="landscape"?Math.max(pw,ph):Math.min(pw,ph);
    const pageH=orient==="landscape"?Math.min(pw,ph):Math.max(pw,ph);
    const usableW=pageW-pageMargin*2;
    const usableH=pageH-pageMargin*2;
    const colWidths=Array.from({length:maxLen},(_,c)=>{
     const max=sheet.rows.reduce((m,row)=>Math.max(m,fmt(row[c]).length),String(sheet.source["!cols"]?.[c]?.wch||10));
     return Math.max(34,Math.min(180,max*baseFont*.53+12));
    });
    const totalW=colWidths.reduce((a,b)=>a+b,0);
    const scale=fitWidth?Math.min(1,usableW/totalW):1;
    const widths=colWidths.map(w=>w*scale);
    const tableW=widths.reduce((a,b)=>a+b,0);
    const fs=baseFont*scale;
    const titleH=26;
    let page=null,y=0;
    const wrapCell=(value,activeFont,maxW)=>{
     const words=fmt(value).replace(/[\r\n\t]+/g," ").split(/\s+/).filter(Boolean);
     if(!words.length)return [""];
     const lines=[];let line="";
     for(const word of words){
      const test=line?`${line} ${word}`:word;
      if(activeFont.widthOfTextAtSize(test,Math.max(4,fs))<=maxW){line=test;continue;}
      if(line)lines.push(line);
      let part="";
      for(const ch of word){
       if(activeFont.widthOfTextAtSize(part+ch,Math.max(4,fs))>maxW&&part){lines.push(part);part=ch;}else part+=ch;
      }
      line=part;
     }
     if(line)lines.push(line);
     return lines.length?lines:[""];
    };
    const rowLines=(row,isHeader=false)=>Array.from({length:maxLen},(_,c)=>wrapCell(row[c],isHeader?bold:font,Math.max(4,widths[c]-8)));
    const rowHeight=(lines)=>Math.max(13,...lines.map(cell=>cell.length*(fs*1.25)+7));
    const drawRow=(row,isHeader=false)=>{
     const lines=rowLines(row,isHeader);
     const h=rowHeight(lines);
     if(showGrid){
      page.drawRectangle({x:pageMargin,y:y-h,width:tableW,height:h,borderColor:rgb(.78,.81,.85),borderWidth:.35,color:isHeader?rgb(.91,.93,.96):rgb(1,1,1)});
     }else if(isHeader){
      page.drawRectangle({x:pageMargin,y:y-h,width:tableW,height:h,color:rgb(.91,.93,.96)});
     }
     let x=pageMargin;
     for(let c=0;c<maxLen;c++){
      if(showGrid&&c>0)page.drawLine({start:{x,y},end:{x,y:y-h},color:rgb(.82,.84,.87),thickness:.3});
      const f=isHeader?bold:font;
      lines[c].forEach((line,i)=>{
       if(line)page.drawText(line,{x:x+4,y:y-5-fs*(i+1)*1.25,size:Math.max(4,fs),font:f,color:rgb(.16,.19,.24),maxWidth:Math.max(4,widths[c]-8)});
      });
      x+=widths[c];
     }
     y-=h;
     return h;
    };
    const makePage=()=>{
     page=pdf.addPage([pageW,pageH]);
     y=pageH-pageMargin;
     page.drawText(sheet.name,{x:pageMargin,y:y-11,size:Math.min(12,fs+3),font:bold,color:rgb(.12,.18,.27)});
     y-=titleH;
     if(repeatHeader&&sheet.rows.length)drawRow(sheet.rows[0],true);
    };
    makePage();
    const start=repeatHeader?1:0;
    for(let r=start;r<sheet.rows.length;r++){
     const nextHeight=rowHeight(rowLines(sheet.rows[r],false));
     if(y-nextHeight<pageMargin)makePage();
     drawRow(sheet.rows[r],false);
    }
    if(!sheet.rows.length)drawRow(["No data"],true);
   }
   const bytes=await pdf.save();
   const blob=new Blob([bytes],{type:"application/pdf"});
   const url=URL.createObjectURL(blob);
   const a=document.createElement("a");a.href=url;a.download=`${safeName(fileName.replace(/\.[^.]+$/,""))}.pdf`;a.click();
   setTimeout(()=>URL.revokeObjectURL(url),1500);
   setSuccess(`PDF generated successfully for worksheet: ${sheetsToExport[0]?.name || "selected tab"}.`);
  }catch(e){setError(e.message||"PDF generation failed. Try reducing font size or choosing Fit to page width.");}
  finally{setBusy(false);}
 };

 return <div className="page-enter excel-pdf-page">
  <div className="page-heading"><div><div className="eyebrow dark"><span/> FINANCE / DOCUMENT TOOLS</div><h1>Excel to PDF Converter</h1><p>Convert the selected worksheet into a clean, paginated PDF while preserving its table columns and layout.</p></div></div>
  <section className="excel-pdf-upload">
   {!workbook?<button className="excel-pdf-dropzone" type="button" onClick={()=>inputRef.current?.click()} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();loadFile(e.dataTransfer.files?.[0]);}}>
    <span className="excel-pdf-upload-icon"><FileSpreadsheet size={28}/></span><strong>Upload your Excel workbook</strong><span>Drag and drop the file here, or browse from your device.</span><small>Supports .xlsx, .xls, .xlsm and .ods</small><span className="primary-button"><Upload size={16}/> Choose Excel file</span>
   </button>:<div className="excel-pdf-file-row"><span className="excel-pdf-file-icon"><FileSpreadsheet size={24}/></span><div><strong>{fileName}</strong><small>{sheets.length} worksheet(s) · {sheets.reduce((n,s)=>n+s.rows.length,0).toLocaleString("en-IN")} populated rows</small></div><button className="secondary-button" onClick={()=>inputRef.current?.click()}>Replace file</button><button className="icon-button" title="Remove file" onClick={()=>{setWorkbook(null);setFileName("");setSuccess("");}}><Trash2 size={16}/></button></div>}
   <input ref={inputRef} type="file" accept=".xlsx,.xls,.xlsm,.xlsb,.ods" hidden onChange={e=>loadFile(e.target.files?.[0])}/>
  </section>
  <section className="excel-pdf-upload" style={{marginTop:12}}>
   <div className="excel-pdf-file-row">
    <span className="excel-pdf-file-icon"><FileSpreadsheet size={22}/></span>
    <div style={{flex:1}}><strong>Bulk import & edit & export</strong><small>Import multiple workbooks, then open any file below to edit its worksheet, columns, rows and PDF layout using the original editor.</small></div>
    <input ref={bulkInputRef} type="file" multiple accept=".xlsx,.xls,.xlsm,.xlsb,.ods" hidden onChange={e=>{const incoming=Array.from(e.target.files||[]);setBulkFiles(prev=>[...prev.filter(old=>!incoming.some(next=>next.name===old.name&&next.size===old.size)),...incoming]);setBulkResults([]);e.target.value="";}}/>
    <button type="button" className="secondary-button" onClick={()=>bulkInputRef.current?.click()}>Choose multiple files</button>
    <button type="button" className="primary-button" disabled={!bulkFiles.length||bulkBusy} onClick={generateBulk}>{bulkBusy?<span className="loading-spinner"/>:<Download size={16}/>} {bulkBusy?"Processing…":`Export ${bulkFiles.length||0} PDFs`}</button>
   </div>
   {bulkFiles.length>0&&<div className="mt-3 space-y-2">
    <div className="text-xs text-slate-600">{bulkFiles.length} workbook(s) imported. Select **Edit & configure** on any workbook to open its own worksheet tabs, column selection, row selection, preview and PDF settings. You can edit each workbook one by one before converting it.</div>
    {bulkFiles.map((f,index)=><div key={`${f.name}-${f.size}-${index}`} className={`excel-pdf-file-row ${fileName===f.name?"is-editing":""}`}>
     <span className="excel-pdf-file-icon"><FileSpreadsheet size={18}/></span>
     <div style={{flex:1,minWidth:0}}><strong>{f.name}</strong><small>{(f.size/1024).toFixed(1)} KB {fileName===f.name?" · Currently open in editor":""}</small></div>
     <button type="button" className={fileName===f.name?"primary-button":"secondary-button"} onClick={()=>loadFile(f)}>{fileName===f.name?"Reopen editor":"Edit & configure"}</button>
     <button type="button" className="icon-button" title={`Remove ${f.name}`} onClick={()=>{
      const isOpen=fileName===f.name;
      setBulkFiles(prev=>prev.filter((_,i)=>i!==index));
      setFileEdits(prev=>{const next={...prev};delete next[f.name];return next;});
      if(isOpen){
       setWorkbook(null);setFileName("");setActiveSheet(0);
       setSelectedColumns({});setSelectedRows({});
       setError("");setSuccess("The removed workbook editor has been closed.");
      }
     }}><Trash2 size={15}/></button>
    </div>)}
   </div>}
   {bulkResults.length>0&&<div className="mt-3 space-y-2">{bulkResults.map(r=><div key={r.name} className={`text-xs rounded-lg p-2 ${r.ok?"bg-emerald-50 text-emerald-700":"bg-rose-50 text-rose-700"}`}><b>{r.name}</b> — {r.message}</div>)}</div>}
  </section>
  {error&&<div className="error-message"><AlertCircle size={16}/>{error}</div>}
  {success&&<div className="excel-pdf-success"><CheckCircle2 size={16}/>{success}</div>}
  {workbook&&<>
   <section className="excel-pdf-field-selection">
    <div className="excel-pdf-section-title"><div><CheckCircle2 size={17}/><strong>Choose fields for the selected tab</strong></div><span>Choose the columns to include from the active worksheet</span></div>
    <div className="excel-pdf-sheet-tabs">{sheets.map((sheet,i)=><button key={sheet.name} className={i===activeSheet?"active":""} onClick={()=>setActiveSheet(i)}>{sheet.name}<small>{(selectedColumns[sheet.name]||[]).length}/{sheet.rows[0]?.length||0} fields</small></button>)}</div>
    {current&&<div className="excel-pdf-field-tools">
      <div><b>{current.name}</b><span>{currentSelected.length} of {current.rows[0]?.length||0} columns selected</span></div>
      <button type="button" className="secondary-button" onClick={()=>setSheetColumns(current.name,current.rows[0]?.map((_,i)=>i)||[])}>Select all</button>
      <button type="button" className="secondary-button" onClick={()=>setSheetColumns(current.name,[])}>Clear all</button>
    </div>}
    {current&&<div className="excel-pdf-field-grid">{(current.rows.find(row=>row.some(v=>fmt(v).trim().replace(/\s+/g,"").toUpperCase()==="SR.NO."))||current.rows[0]||[]).map((heading,i)=><label key={`${current.name}-${i}`}><input type="checkbox" checked={currentSelected.includes(i)} onChange={e=>toggleColumn(current.name,i,e.target.checked)}/><span><b>{fmt(heading)||`Column ${i+1}`}</b><small>Column {XLSX.utils.encode_col(i)}</small></span></label>)}</div>}
   </section>
   <section className="excel-pdf-settings">
    <div className="excel-pdf-section-title"><div><Settings2 size={17}/><strong>PDF layout settings</strong></div><span>Applied to the selected worksheet</span></div>
    <div className="excel-pdf-setting-grid">
     <label>Page size<select value={paper} onChange={e=>setPaper(e.target.value)}><option value="A4">A4</option><option value="LETTER">Letter</option></select></label>
     <label>Orientation<select value={orientation} onChange={e=>setOrientation(e.target.value)}><option value="AUTO">Auto detect</option><option value="portrait">Portrait</option><option value="landscape">Landscape</option></select></label>
     <label>Font size<select value={fontSize} onChange={e=>setFontSize(Number(e.target.value))}><option value={6}>Compact (6 pt)</option><option value={7}>Small (7 pt)</option><option value={8}>Standard (8 pt)</option><option value={9}>Comfortable (9 pt)</option><option value={10}>Large (10 pt)</option></select></label>
     <label>Page margin<select value={margin} onChange={e=>setMargin(Number(e.target.value))}><option value={18}>Narrow</option><option value={28}>Normal</option><option value={42}>Wide</option></select></label>
    </div>
    <div className="excel-pdf-checks">
     <label><input type="checkbox" checked={fitWidth} onChange={e=>setFitWidth(e.target.checked)}/> Fit columns to page width</label>
     <label><input type="checkbox" checked={repeatHeader} onChange={e=>setRepeatHeader(e.target.checked)}/> Repeat first row as table header</label>
     <label><input type="checkbox" checked={showGrid} onChange={e=>setShowGrid(e.target.checked)}/> Show table borders</label>
    </div>
   </section>
   <section className="excel-pdf-preview">
    <div className="excel-pdf-section-title"><div><Eye size={17}/><strong>Worksheet preview</strong></div><span>Uncheck rows to exclude them; the table header is always retained</span></div>
    <div className="excel-pdf-sheet-tabs">{sheets.map((s,i)=><button key={s.name} className={i===activeSheet?"active":""} onClick={()=>setActiveSheet(i)}>{s.name}<small>{s.rows.length} rows</small></button>)}</div>
    <div className="excel-pdf-table-wrap"><table><tbody>{previewRows.map((row,r)=>{
     const isHeaderRow=r===currentHeaderIndex || (currentHeaderIndex===-1&&r===0);
     const flags=selectedRows[current?.name]||current?.rows.map(()=>true);
     return <tr key={r} className={isHeaderRow?"header-row":""}>
      <td className="excel-pdf-row-toggle"><input type="checkbox" aria-label={`Include row ${r+1}`} checked={isHeaderRow||flags[r]!==false} disabled={isHeaderRow} onChange={e=>setSelectedRows(prev=>({...prev,[current.name]:(prev[current.name]||current.rows.map(()=>true)).map((value,index)=>index===r?e.target.checked:value)}))}/></td>
      {Array.from({length:currentSelected.length},(_,c)=><td key={c}>{fmt(row[c])||" "}</td>)}
     </tr>;
    })}</tbody></table></div>
    {current?.rows.length>12&&<p className="excel-pdf-preview-note">+ {current.rows.length-12} more rows will be included in the PDF.</p>}
   </section>
   <div className="excel-pdf-actions"><span><FileText size={16}/> Only “{current?.name}” from the currently open workbook will be exported.</span><button className="primary-button" disabled={busy} onClick={generate}>{busy?<span className="loading-spinner"/>:<Download size={16}/>} {busy?"Generating PDF…":"Convert & Download PDF"}</button></div>
  </>}
 </div>;
}
