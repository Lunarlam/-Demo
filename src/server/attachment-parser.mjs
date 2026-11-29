import {parentPort,workerData} from 'node:worker_threads';
import {pathToFileURL} from 'node:url';
try {
 const buffer=Buffer.from(workerData.buffer);let content='',mime=workerData.mime;
 if(workerData.kind==='image'){
  const sharp=(await import(pathToFileURL(workerData.sharpEntry).href)).default;
  const input=sharp(buffer,{limitInputPixels:20000000,failOn:'warning'}),metadata=await input.metadata();
  if(!['png','jpeg','webp'].includes(metadata.format)||metadata.pages>1)throw new Error('只支持静态 PNG、JPEG 和 WebP 图片');
  const output=await input.rotate().resize({width:2048,height:2048,fit:'inside',withoutEnlargement:true}).png().toBuffer();
  if(output.length>2*1024*1024)throw new Error('图片转换后过大，请缩小图片后重试');
  content=output.toString('base64');mime='image/png';
 }else if(workerData.extension==='.pdf'){
  const {PDFParse}=await import(pathToFileURL(workerData.pdfEntry).href);
  const parser=new PDFParse({data:buffer,isEvalSupported:false,stopAtErrors:true,maxImageSize:20000000});
  try{const info=await parser.getInfo();if(info.total>30)throw new Error('PDF 最多30页');content=(await parser.getText()).text.replace(/-- \d+ of \d+ --/g,'').trim();}finally{await parser.destroy();}
 }else if(workerData.extension==='.docx'){
  const zip=(await import(pathToFileURL(workerData.zipEntry).href)).default;
  await new Promise((done,fail)=>{zip.fromBuffer(buffer,{lazyEntries:true},(error,archive)=>{if(error){fail(error);return;}let bytes=0,entries=0;archive.on('error',fail);archive.on('end',done);archive.on('entry',entry=>{bytes+=entry.uncompressedSize;entries++;if(bytes>16*1024*1024||entries>256||entry.generalPurposeBitFlag&1){archive.close();fail(new Error('DOCX 压缩内容过大或已加密'));return;}archive.readEntry();});archive.readEntry();});});

  const mammoth=(await import(pathToFileURL(workerData.docxEntry).href)).default;
  content=(await mammoth.extractRawText({buffer},{externalFileAccess:false})).value.trim();
 }else{
  content=new TextDecoder('utf-8',{fatal:true}).decode(buffer);
  if(content.includes(String.fromCharCode(0)))throw new Error('仅支持 UTF-8 文本文件');
 }
 if(workerData.kind==='text'){
  if(!content.trim())throw new Error('未提取到正文；扫描版 PDF 暂不支持 OCR');
  if(content.length>20000)throw new Error('提取正文超过20,000字符，请拆分文件；不会静默截短');
 }
 parentPort.postMessage({content,mime});
}catch(error){parentPort.postMessage({error:error instanceof Error?error.message:'文件解析失败'});}
