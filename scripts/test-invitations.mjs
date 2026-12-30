import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import vm from 'node:vm';
const src=readFileSync('app/packing.js','utf8');
const sender=readFileSync('supabase/functions/family-invite/index.ts','utf8');
const code='a'.repeat(64), landing='https://sarahannkuhn97-hub.github.io/little-luggage/app/';
const link=landing+'#join='+code;
let handler, mail, copied, password='', permitted=false;
const ctx=vm.createContext({Response,cloud:{landing},notify(){},navigator:{clipboard:{writeText:x=>copied=x}},
 Deno:{serve:fn=>handler=fn,env:{get:k=>k==='LL_INVITE_SMTP_PASSWORD'?password:'test'}},
 fetch:async(url,req)=>{
   assert.equal(JSON.parse(req.body).invite_code,code);
   return permitted?Response.json('recipient@example.invalid'):Response.json({}, {status:403});
 },
 nodemailer:{createTransport:()=>({sendMail:async m=>{mail=m;return {accepted:[m.to.address]}}})}
});
vm.runInContext(stripTypeScriptTypes(sender.replace(/^import .*$/m,'')),ctx);
vm.runInContext(src.slice(src.indexOf('function invitationMessage'),src.indexOf('function familyPage')),ctx);
const request=()=>handler(new Request('https://example.invalid',{method:'POST',headers:{Authorization:'Bearer test'},
 body:JSON.stringify({code,email:'wrong@example.invalid'})}));
assert.equal((await request()).status,503);
password='fake';
assert.equal((await request()).status,403);
assert.equal(mail,undefined);
permitted=true;
assert.equal((await request()).status,200);
assert.equal(mail.to.address,'recipient@example.invalid');
assert.ok(mail.html.includes('href="'+link+'"') && mail.text.includes(link));
assert.equal(mail.from.address,'luggage@tellyho.co.za');
await ctx.copyInvitation(null,code);
assert.equal(copied,link);
assert.ok(new URL(ctx.invitationMessage(code).whatsapp).searchParams.get('text').endsWith(copied));
console.log('PASS owner checks, mail envelope, identical email, WhatsApp and copied links');
