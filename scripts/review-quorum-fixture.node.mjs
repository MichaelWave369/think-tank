import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {CARD_SCHEMA,RECEIPT_SCHEMA,CARD_DOMAIN,RECEIPT_DOMAIN,CLASSIFICATION,SEATS,CHOICES,QUESTIONS,canonical,makeCard,validateCard,cardDigest,makeBallot,evaluate,makeReceipt,verifyReceipt} from "./review-quorum-fixture.mjs";

const card=()=>makeCard("FIXTURE-001",1,"Q-PAPER");
const hash=(prefix,raw)=>createHash("sha256").update(Buffer.concat([Buffer.from(prefix,"utf8"),Buffer.from(raw,"utf8")])).digest("hex");
function independentCanonical(x){
 if(Array.isArray(x))return "["+x.map(independentCanonical).join(",")+"]";
 if(x!==null&&typeof x==="object")return "{"+Object.entries(x).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>JSON.stringify(k)+":"+independentCanonical(v)).join(",")+"}";
 return JSON.stringify(x);
}
function oracle(states){
 const support=[],dissent=[],abstain=[],missing=[];
 for(let j=0;j<3;j++){const seat=String.fromCharCode(65+j);switch(states[j]){case 0:missing.push(seat);break;case 1:support.push(seat);break;case 2:dissent.push(seat);break;case 3:abstain.push(seat);break}}
 const thresholdReached=support.length>=2,blocked=dissent.length!==0,complete=missing.length===0;
 return {thresholdReached,blocked,complete,status:blocked?"BLOCKED_BY_OBJECTION":!complete?"INCOMPLETE":thresholdReached?"THRESHOLD_REACHED":"UNRESOLVED",supportingSeats:support,dissentSeats:dissent,abstainingSeats:abstain,missingSeats:missing};
}
function permutations(xs){if(!xs.length)return [[]];return xs.flatMap((x,i)=>permutations(xs.filter((_,j)=>j!==i)).map(rest=>[x,...rest]))}
test("fixed invented questions, exact card schema and domain-separated canonical digest",()=>{
 assert.deepEqual(Object.keys(QUESTIONS),["Q-PAPER","Q-CARDBOARD","Q-MOSAIC"]);assert.deepEqual(SEATS,["A","B","C"]);assert.deepEqual(CHOICES,["support","object","abstain"]);
 const c=card();assert.equal(c.schema,CARD_SCHEMA);assert.equal(c.classification,CLASSIFICATION);assert.equal(c.authority,"NONE");
 const raw=independentCanonical(c);assert.equal(canonical(c),raw);assert.equal(cardDigest(c),hash(CARD_DOMAIN,raw));assert.notEqual(cardDigest(c),hash(RECEIPT_DOMAIN,raw));assert.notEqual(cardDigest(c),hash("",raw));
 assert.notEqual(cardDigest(c),cardDigest(makeCard(c.cardId,2,c.questionId)));assert.notEqual(cardDigest(c),cardDigest(makeCard(c.cardId,1,"Q-MOSAIC")));
});
test("exhaust all 64 absent/support/object/abstain states and 226 ballot-order permutations",()=>{
 let cases=0,orders=0;
 for(let a=0;a<4;a++)for(let b=0;b<4;b++)for(let c=0;c<4;c++){
  const states=[a,b,c],expected=oracle(states),fixture=card(),votes=states.flatMap((n,i)=>n?[makeBallot(fixture,SEATS[i],CHOICES[n-1])]:[]);
  const first=makeReceipt(fixture,votes),base=canonical(first);cases++;
  for(const ordering of permutations(votes)){
   const result=evaluate(fixture,ordering);for(const [k,v] of Object.entries(expected))assert.deepEqual(result[k],v);
   assert.equal(result.supportThreshold,2);assert.equal(result.classification,CLASSIFICATION);assert.equal(result.authority,"NONE");
   assert.equal(canonical(makeReceipt(fixture,ordering)),base);assert.deepEqual(verifyReceipt(base),first);orders++;
  }
 }
 assert.equal(cases,64);assert.equal(orders,226);
});
test("threshold is separate from objection, missing seat and explicit abstention",()=>{
 const c=card(),a=makeBallot(c,"A","support"),b=makeBallot(c,"B","support");
 const incomplete=evaluate(c,[a,b]);assert.equal(incomplete.thresholdReached,true);assert.equal(incomplete.status,"INCOMPLETE");assert.deepEqual(incomplete.missingSeats,["C"]);
 const blocked=evaluate(c,[a,b,makeBallot(c,"C","object")]);assert.equal(blocked.thresholdReached,true);assert.equal(blocked.status,"BLOCKED_BY_OBJECTION");assert.deepEqual(blocked.dissentSeats,["C"]);
 const abstained=evaluate(c,[a,b,makeBallot(c,"C","abstain")]);assert.equal(abstained.status,"THRESHOLD_REACHED");assert.deepEqual(abstained.abstainingSeats,["C"]);assert.equal(abstained.authority,"NONE");
});
test("strict card, fixed content, revision and field rejection",()=>{
 const c=card();
 for(const x of [null,[],{...c,extra:true},{...c,schema:"new"},{...c,cardId:"private"},{...c,cardId:"FIXTURE-000"},{...c,revision:0},{...c,revision:1000},{...c,revision:1.5},{...c,revision:"1"},{...c,revision:NaN},{...c,revision:Infinity},{...c,revision:true},{...c,questionId:"Q-SECRET"},{...c,payload:"arbitrary text"},{...c,authority:"RUN"},{...c,classification:"LIVE"}])assert.throws(()=>validateCard(x));
 assert.throws(()=>makeCard("FIXTURE-001",1,"Q-PRIVATE"));assert.doesNotThrow(()=>makeCard("FIXTURE-999",999,"Q-MOSAIC"));
});
test("duplicate, unknown, malformed, altered and stale ballot refusals without mutation",()=>{
 const c=card(),a=makeBallot(c,"A","support"),b=makeBallot(c,"B","object"),snapshot=canonical({c,a,b});
 for(const ballots of [null,{},[a,a],[a,{...a,choice:"object"}],[a,b,{...a,seat:"C"},{...b,seat:"C"}],[{...a,seat:"D"}],[{...a,seat:1}],[{...a,choice:"approve"}],[{...a,choice:true}],[{...a,authority:"NONE"}],[{...a,cardDigest:"0".repeat(64)}],[{...a,cardDigest:a.cardDigest.toUpperCase()}],[null]])assert.throws(()=>evaluate(c,ballots));
 assert.throws(()=>evaluate(makeCard(c.cardId,2,c.questionId),[a]));assert.throws(()=>evaluate(makeCard(c.cardId,1,"Q-MOSAIC"),[a]));
 evaluate(c,[b,a]);makeReceipt(c,[b,a]);assert.equal(canonical({c,a,b}),snapshot);
 const frozen=Object.freeze([Object.freeze(b),Object.freeze(a)]);assert.doesNotThrow(()=>makeReceipt(Object.freeze(c),frozen));
});
test("canonical receipt, independent SHA, read-only recomputation and domain separation",()=>{
 const c=card(),r=makeReceipt(c,[makeBallot(c,"B","abstain"),makeBallot(c,"A","support")]),raw=canonical(r);
 assert.equal(r.payload.schema,RECEIPT_SCHEMA);assert.equal(r.payload.classification,CLASSIFICATION);assert.equal(r.payload.authority,"NONE");
 assert.equal(r.sha256,hash(RECEIPT_DOMAIN,independentCanonical(r.payload)));assert.notEqual(r.sha256,hash(CARD_DOMAIN,independentCanonical(r.payload)));
 assert.deepEqual(verifyReceipt(raw),r);assert.equal(canonical(verifyReceipt(raw)),raw);
});
test("malformed/noncanonical/duplicate/tampered and rehashed forged outcomes refused",()=>{
 const c=card(),r=makeReceipt(c,[makeBallot(c,"A","support"),makeBallot(c,"B","object")]),raw=canonical(r);
 for(const bad of ["{",raw+"\n",JSON.stringify(r,null,2),raw.replace('"sha256":','"sha256":"'+r.sha256+'","sha256":'),"x".repeat(16385)])assert.throws(()=>verifyReceipt(bad));
 for(const mutate of [w=>w.sha256="f".repeat(64),w=>w.payload.schema="new",w=>w.payload.classification="LIVE",w=>w.payload.authority="RUN",w=>w.payload.card.revision=2,w=>w.payload.ballots.reverse(),w=>w.payload.ballots.push({...w.payload.ballots[0]}),w=>w.payload.outcome.status="THRESHOLD_REACHED",w=>w.payload.outcome.extra=true]){
  const w=structuredClone(r);mutate(w);assert.throws(()=>verifyReceipt(canonical(w)));
 }
 const forged=structuredClone(r);forged.payload.outcome.status="THRESHOLD_REACHED";forged.payload.outcome.blocked=false;forged.payload.outcome.dissentSeats=[];forged.sha256=hash(RECEIPT_DOMAIN,canonical(forged.payload));assert.throws(()=>verifyReceipt(canonical(forged)));
 const stale=structuredClone(r);stale.payload.card.revision=2;stale.sha256=hash(RECEIPT_DOMAIN,canonical(stale.payload));assert.throws(()=>verifyReceipt(canonical(stale)));
});
test("module source is pure stdlib crypto, no execution/storage/network/provider imports",()=>{
 const raw=readFileSync(new URL("./review-quorum-fixture.mjs",import.meta.url),"utf8");
 assert.deepEqual([...raw.matchAll(/^import .* from "([^"]+)";$/gm)].map(m=>m[1]),["node:crypto"]);
 assert.doesNotMatch(raw,/\b(fetch|WebSocket|XMLHttpRequest|child_process|execFile|spawn|writeFile|readFile|localStorage|indexedDB|eval)\b/);
});
