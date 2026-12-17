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
 const [workbook,setWorkbook]=useState(null),[fileName,setFileName]=useState(""),[activeSheet,setActiveSheet]=useState(0);
 const [orientation,setOrientation]=useState("AUTO"),[paper,setPaper]=useState("A4"),[fontSize,setFontSize]=useState(8),[margin,setMargin]=useState(28);
 const [repeatHeader,setRepeatHeader]=useState(true),[showGrid,setShowGrid]=useState(true),[fitWidth,setFitWidth]=useState(true);
 const [selectedColumns,setSelectedColumns]=useState({});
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
 const setSheetColumns=(sheetName,next)=>setSelectedColumns(prev=>({...prev,[sheetName]:next}));
 const toggleColumn=(sheetName,index,checked)=>{
  const sheet=sheets.find(x=>x.name===sheetName);if(!sheet)return;
  const all=sheet.rows[0]?.map((_,i)=>i)||[];
  const existing=selectedColumns[sheetName]||all;
  setSheetColumns(sheetName,checked?[...existing,index].sort((a,b)=>a-b):existing.filter(i=>i!==index));
 };

 const loadFile=async file=>{
  if(!file)return;
  setError("");setSuccess("");
  const ext=file.name.split(".").pop().toLowerCase();
  if(!["xlsx","xls","xlsm","xlsb","ods"].includes(ext)){setError("Please upload an Excel workbook (.xlsx, .xls, .xlsm or .ods).");return;}
  try{
   const bytes=await file.arrayBuffer();
   const wb=XLSX.read(bytes,{type:"array",cellDates:true,raw:false});
   if(!wb.SheetNames.length)throw new Error("The workbook does not contain any worksheets.");
   setWorkbook(wb);setFileName(file.name);setActiveSheet(0);
   const columnSelection={};
   wb.SheetNames.forEach(name=>{
    const rows=XLSX.utils.sheet_to_json(wb.Sheets[name],{header:1,raw:false,defval:""});
    const header=rows.find(row=>row.some(v=>String(v??"").trim()!==""))||[];
    columnSelection[name]=header.map((_,i)=>i);
   });
   setSelectedColumns(columnSelection);
  }catch(e){setWorkbook(null);setFileName("");setError(e.message||"Unable to read this workbook.");}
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
   const sheetsToExport=sheets.map(sheet=>{
    const selected=selectedColumns[sheet.name]||sheet.rows[0]?.map((_,i)=>i)||[];
    return {...sheet,selectedColumns:selected,rows:sheet.rows.map(row=>selected.map(i=>row[i]))};
   }).filter(sheet=>sheet.rows.length&&sheet.selectedColumns.length);
   if(!sheetsToExport.length)throw new Error("Select at least one worksheet column before converting.");
   for(const sheet of sheetsToExport){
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
   setSuccess(`PDF generated successfully with ${sheetsToExport.length} worksheet(s).`);
  }catch(e){setError(e.message||"PDF generation failed. Try reducing font size or choosing Fit to page width.");}
  finally{setBusy(false);}
 };

 return <div className="page-enter excel-pdf-page">
  <div className="page-heading"><div><div className="eyebrow dark"><span/> FINANCE / DOCUMENT TOOLS</div><h1>Excel to PDF Converter</h1><p>Convert Excel worksheets into clean, paginated PDFs with readable tables and consistent formatting.</p></div></div>
  <section className="excel-pdf-upload">
   {!workbook?<button className="excel-pdf-dropzone" type="button" onClick={()=>inputRef.current?.click()} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();loadFile(e.dataTransfer.files?.[0]);}}>
    <span className="excel-pdf-upload-icon"><FileSpreadsheet size={28}/></span><strong>Upload your Excel workbook</strong><span>Drag and drop the file here, or browse from your device.</span><small>Supports .xlsx, .xls, .xlsm and .ods</small><span className="primary-button"><Upload size={16}/> Choose Excel file</span>
   </button>:<div className="excel-pdf-file-row"><span className="excel-pdf-file-icon"><FileSpreadsheet size={24}/></span><div><strong>{fileName}</strong><small>{sheets.length} worksheet(s) · {sheets.reduce((n,s)=>n+s.rows.length,0).toLocaleString("en-IN")} populated rows</small></div><button className="secondary-button" onClick={()=>inputRef.current?.click()}>Replace file</button><button className="icon-button" title="Remove file" onClick={()=>{setWorkbook(null);setFileName("");setSuccess("");}}><Trash2 size={16}/></button></div>}
   <input ref={inputRef} type="file" accept=".xlsx,.xls,.xlsm,.xlsb,.ods" hidden onChange={e=>loadFile(e.target.files?.[0])}/>
  </section>
  {error&&<div className="error-message"><AlertCircle size={16}/>{error}</div>}
  {success&&<div className="excel-pdf-success"><CheckCircle2 size={16}/>{success}</div>}
  {workbook&&<>
   <section className="excel-pdf-field-selection">
    <div className="excel-pdf-section-title"><div><CheckCircle2 size={17}/><strong>Choose fields for PDF</strong></div><span>Choose the columns to include for each worksheet</span></div>
    <div className="excel-pdf-sheet-tabs">{sheets.map((sheet,i)=><button key={sheet.name} className={i===activeSheet?"active":""} onClick={()=>setActiveSheet(i)}>{sheet.name}<small>{(selectedColumns[sheet.name]||[]).length}/{sheet.rows[0]?.length||0} fields</small></button>)}</div>
    {current&&<div className="excel-pdf-field-tools">
      <div><b>{current.name}</b><span>{currentSelected.length} of {current.rows[0]?.length||0} columns selected</span></div>
      <button type="button" className="secondary-button" onClick={()=>setSheetColumns(current.name,current.rows[0]?.map((_,i)=>i)||[])}>Select all</button>
      <button type="button" className="secondary-button" onClick={()=>setSheetColumns(current.name,[])}>Clear all</button>
    </div>}
    {current&&<div className="excel-pdf-field-grid">{(current.rows[0]||[]).map((heading,i)=><label key={`${current.name}-${i}`}><input type="checkbox" checked={currentSelected.includes(i)} onChange={e=>toggleColumn(current.name,i,e.target.checked)}/><span><b>{fmt(heading)||`Column ${i+1}`}</b><small>Column {XLSX.utils.encode_col(i)}</small></span></label>)}</div>}
   </section>
   <section className="excel-pdf-settings">
    <div className="excel-pdf-section-title"><div><Settings2 size={17}/><strong>PDF layout settings</strong></div><span>Applied to all worksheets</span></div>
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
    <div className="excel-pdf-section-title"><div><Eye size={17}/><strong>Worksheet preview</strong></div><span>Showing first 12 rows</span></div>
    <div className="excel-pdf-sheet-tabs">{sheets.map((s,i)=><button key={s.name} className={i===activeSheet?"active":""} onClick={()=>setActiveSheet(i)}>{s.name}<small>{s.rows.length} rows</small></button>)}</div>
    <div className="excel-pdf-table-wrap"><table><tbody>{previewRows.map((row,r)=><tr key={r} className={r===0&&repeatHeader?"header-row":""}>{Array.from({length:current?.cols||1},(_,c)=><td key={c}>{fmt(row[c])||" "}</td>)}</tr>)}</tbody></table></div>
    {current?.rows.length>12&&<p className="excel-pdf-preview-note">+ {current.rows.length-12} more rows will be included in the PDF.</p>}
   </section>
   <div className="excel-pdf-actions"><span><FileText size={16}/> {sheets.length} worksheet(s) will be exported in one PDF.</span><button className="primary-button" disabled={busy} onClick={generate}>{busy?<span className="loading-spinner"/>:<Download size={16}/>} {busy?"Generating PDF…":"Convert & Download PDF"}</button></div>
  </>}
 </div>;
}
