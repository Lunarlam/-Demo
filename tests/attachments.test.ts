import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
process.env.DATABASE_PATH=join(mkdtempSync(join(tmpdir(),'forma-attachment-test-')),'test.sqlite');
const store=await import('../src/server/db');
const {uploadAttachment,snapshotAttachments,runAttachments,attachmentMessage}=await import('../src/server/attachments');
const owner=randomUUID();store.exec('INSERT INTO sessions VALUES (?,?,?)',owner,randomUUID(),Date.now()+86400000);
const project=()=>{const id=randomUUID();store.exec('INSERT INTO projects(id,owner,title,updated) VALUES (?,?,?,?)',id,owner,'附件测试',Date.now());return id;};
function pdf(){
 const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
 const stream='BT /F1 12 Tf 40 700 Td (PDF attachment requirement) Tj ET';objects.push('<< /Length '+stream.length+' >>\nstream\n'+stream+'\nendstream');
 let data='%PDF-1.4\n',offsets=[0];for(const [i,value] of objects.entries()){offsets.push(Buffer.byteLength(data));data+=(i+1)+' 0 obj\n'+value+'\nendobj\n';}
 const xref=Buffer.byteLength(data);data+='xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';return Buffer.from(data);
}
test('附件真实解析 PNG、PDF、Word 和 UTF-8 文本，不公开正文',async()=>{
 const text=await uploadAttachment(owner,new File(['任务需求：保存记录。'],'requirements.md',{type:'text/markdown'}));assert.equal(text.kind,'text');assert.ok(text.characters>0);assert.ok(!('content' in text));
 const png=await sharp({create:{width:20,height:20,channels:3,background:'#8270de'}}).png().toBuffer();
 const image=await uploadAttachment(owner,new File([new Uint8Array(png)],'design.png',{type:'image/png'}));assert.equal(image.kind,'image');assert.equal(image.mime,'image/png');
 const document=await uploadAttachment(owner,new File([new Uint8Array(pdf())],'requirements.pdf',{type:'application/pdf'}));assert.ok(snapshotAttachments(owner,[document.id])[0].content.includes('PDF attachment requirement'));
 const word=await uploadAttachment(owner,new File([new Uint8Array(Buffer.from('UEsDBBQAAAAIADRzfV3mdcR+0gAAAIsBAAATAAAAW0NvbnRlbnRfVHlwZXNdLnhtbH2QvVLDMAzHX8XnlasVGBh6SToAKzD0BXSOkvjw11luad++Sls6cIVR+n/8ZLebQ/BqT4Vdip1+NI3e9O32mImVKJE7Pdea1wBsZwrIJmWKooypBKwylgky2i+cCJ6a5hlsipViXdWlQ/ftK42481W9HWR9oRTyrNXLxbiwOo05e2exig77OPyirK4EI8mzh2eX+UEMGu4SFuVvwDX3Ic8ubiD1iaW+YxAXfKcywJDsLkjS/F9z5840js7SLb+05ZIsMbs4BW9uSkAXf+6H83f3J1BLAwQUAAAACAA0c31dXzOVUpUAAAAHAQAACwAAAF9yZWxzLy5yZWxzjc87DsIwDAbgq0Q+QJ0yMKCmXVi6Ii4QJW5T0TzkhNftycBAEQOjf//6LHfDw6/iRpyXGBS0jYSh70606lKD7JaURW2ErMCVkg6I2TjyOjcxUaibKbLXpY48Y9LmomfCnZR75E8DtqYYrQIebQvi/Ez0jx2naTF0jObqKZQfJ74aVdY8U1Fwj2zRvuOmsoB9h5sX+xdQSwMEFAAAAAgANHN9XUdczTKMAAAAwgAAABEAAAB3b3JkL2RvY3VtZW50LnhtbEWOTRKCMAyFr8L0AARduGD4OYbrUiJ0hjY1DaK3t8GFmy9585KXdOM7bNULOXuKvbnUjRmH7mhncnvAKFWxY26P3qwiqQXIbsVgc00JY/EexMFKkbzAQTwnJoc5+7iEDa5Nc4NgfTQaOdH80ZoUrJDhXlYqK2Ldel5jfO6eUfsOdEDJJ9PJXwj8Hxy+UEsBAhQDFAAAAAgANHN9XeZ1xH7SAAAAiwEAABMAAAAAAAAAAAAAAIABAAAAAFtDb250ZW50X1R5cGVzXS54bWxQSwECFAMUAAAACAA0c31dXzOVUpUAAAAHAQAACwAAAAAAAAAAAAAAgAEDAQAAX3JlbHMvLnJlbHNQSwECFAMUAAAACAA0c31dR1zNMowAAADCAAAAEQAAAAAAAAAAAAAAgAHBAQAAd29yZC9kb2N1bWVudC54bWxQSwUGAAAAAAMAAwC5AAAAfAIAAAAA','base64'))],'requirements.docx'));assert.ok(snapshotAttachments(owner,[word.id])[0].content.includes('Word attachment requirement'));
 const job=store.createRun(project(),owner,'参考附件','demo',randomUUID(),[],[text.id,image.id,document.id,word.id]);const fixed=runAttachments(job.id);assert.equal(fixed.length,4);store.exec('UPDATE attachments SET content=? WHERE id=?','后续变化',text.id);assert.deepEqual(runAttachments(job.id),fixed);
 const message=attachmentMessage('需求',fixed);assert.ok(Array.isArray(message));assert.ok(message.some(part=>part.type==='image_url'&&part.image_url.url.startsWith('data:image/png;base64,')));
 assert.ok(message[0].type==='text'&&message[0].text.includes('任务需求'));
});
test('附件拒绝越权、错误格式、超限、二进制和无视觉模型，事务回滚',async()=>{
 const text=await uploadAttachment(owner,new File(['data'],'notes.txt'));assert.throws(()=>snapshotAttachments(randomUUID(),[text.id]),/不属于/);assert.throws(()=>snapshotAttachments(owner,[text.id,text.id]));
 await assert.rejects(uploadAttachment(owner,new File(['no'],'malware.exe')),/不支持/);await assert.rejects(uploadAttachment(owner,new File(['secret'],'.env.local')),/私有/);await assert.rejects(uploadAttachment(owner,new File(['bad'],'fake.pdf')),/有效 PDF/);await assert.rejects(uploadAttachment(owner,new File(['bad'],'fake.docx')),/有效 DOCX/);await assert.rejects(uploadAttachment(owner,new File([new Uint8Array([0xff,0xff])],'binary.txt')),/解析/);await assert.rejects(uploadAttachment(owner,new File(['x'.repeat(20001)],'large.txt')),/20,000/);await assert.rejects(uploadAttachment(owner,new File([new Uint8Array(2*1024*1024+1)],'huge.png')),/2MB/);
 const png=await sharp({create:{width:2,height:2,channels:3,background:'white'}}).png().toBuffer();const image=await uploadAttachment(owner,new File([new Uint8Array(png)],'test.png'));
 const previous={key:process.env.OPENAI_API_KEY,model:process.env.OPENAI_MODEL,enabled:process.env.BUILTIN_MODEL_ENABLED,vision:process.env.OPENAI_VISION_ENABLED};Object.assign(process.env,{OPENAI_API_KEY:'test-attachment-key',OPENAI_MODEL:'mock',BUILTIN_MODEL_ENABLED:'true',OPENAI_VISION_ENABLED:'false'});
 try{const pid=project();assert.throws(()=>store.createRun(pid,owner,'图片','model',randomUUID(),[],[image.id]),/图片输入/);assert.equal(store.all('SELECT * FROM runs WHERE project_id=?',pid).length,0);process.env.OPENAI_VISION_ENABLED='true';const job=store.createRun(project(),owner,'图片','model',randomUUID(),[],[image.id]);assert.equal(runAttachments(job.id).length,1);}
 finally{for(const [key,value] of Object.entries({OPENAI_API_KEY:previous.key,OPENAI_MODEL:previous.model,BUILTIN_MODEL_ENABLED:previous.enabled,OPENAI_VISION_ENABLED:previous.vision})){if(value===undefined)delete process.env[key];else process.env[key]=value;}}
});
