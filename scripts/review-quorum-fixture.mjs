/** Original deterministic teaching fixture. No I/O, provider, signing or authority. */
import { createHash } from "node:crypto";

export const CARD_SCHEMA="thinktank.review.fixture.card.v1";
export const RECEIPT_SCHEMA="thinktank.review.fixture.receipt.v1";
export const CARD_DOMAIN="thinktank.review.fixture.card.v1\0";
export const RECEIPT_DOMAIN="thinktank.review.fixture.receipt.v1\0";
export const CLASSIFICATION="REVIEW_FIXTURE_ONLY";
export const SEATS=Object.freeze(["A","B","C"]);
export const CHOICES=Object.freeze(["support","object","abstain"]);
export const QUESTIONS=Object.freeze({
 "Q-PAPER":"Should the invented paper lantern use a round cutout?",
 "Q-CARDBOARD":"Should the imaginary cardboard exhibit include a blue panel?",
 "Q-MOSAIC":"Should the fictional mosaic alternate two geometric shapes?"
});
const MAX_BYTES=16384;
const req=(ok,why)=>{if(!ok)throw Error(why)};
const copy=x=>JSON.parse(JSON.stringify(x));
function fields(x,keys){req(x!==null&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k)),"INVALID_FIELDS")}
function digestShape(x){return typeof x==="string"&&/^[0-9a-f]{64}$/.test(x)}
export function canonical(x){
 if(x===null||typeof x==="string"||typeof x==="boolean")return JSON.stringify(x);
 if(typeof x==="number"){req(Number.isSafeInteger(x)&&!Object.is(x,-0),"INVALID_INTEGER");return JSON.stringify(x)}
 if(Array.isArray(x))return "["+x.map(canonical).join(",")+"]";
 req(x&&typeof x==="object","INVALID_VALUE");return "{"+Object.keys(x).sort().map(k=>JSON.stringify(k)+":"+canonical(x[k])).join(",")+"}";
}
function hash(domain,value){return createHash("sha256").update(domain,"utf8").update(canonical(value),"utf8").digest("hex")}
export function validateCard(card){
 fields(card,["schema","cardId","revision","questionId","payload","classification","authority"]);
 req(card.schema===CARD_SCHEMA&&card.classification===CLASSIFICATION&&card.authority==="NONE","INVALID_CARD_SCOPE");
 req(typeof card.cardId==="string"&&/^FIXTURE-[0-9]{3}$/.test(card.cardId)&&card.cardId!=="FIXTURE-000","INVALID_CARD_ID");
 req(typeof card.revision==="number"&&Number.isSafeInteger(card.revision)&&card.revision>=1&&card.revision<=999,"INVALID_REVISION");
 req(typeof card.questionId==="string"&&Object.hasOwn(QUESTIONS,card.questionId)&&card.payload===QUESTIONS[card.questionId],"INVALID_FIXTURE_PAYLOAD");
 return card;
}
export function makeCard(cardId,revision,questionId){
 req(typeof questionId==="string"&&Object.hasOwn(QUESTIONS,questionId),"INVALID_QUESTION");
 return validateCard({schema:CARD_SCHEMA,cardId,revision,questionId,payload:QUESTIONS[questionId],classification:CLASSIFICATION,authority:"NONE"});
}
export function cardDigest(card){validateCard(card);return hash(CARD_DOMAIN,card)}
export function makeBallot(card,seat,choice){
 const row={seat,choice,cardDigest:cardDigest(card)};
 normalizeBallots(card,[row]);return row;
}
function normalizeBallots(card,ballots){
 const expected=cardDigest(card);
 req(Array.isArray(ballots)&&ballots.length<=SEATS.length,"INVALID_BALLOT_SET");
 const observed=new Set();
 for(const ballot of ballots){
  fields(ballot,["seat","choice","cardDigest"]);
  req(typeof ballot.seat==="string"&&SEATS.includes(ballot.seat),"UNKNOWN_FIXTURE_SEAT");
  req(typeof ballot.choice==="string"&&CHOICES.includes(ballot.choice),"INVALID_CHOICE");
  req(!observed.has(ballot.seat),"DUPLICATE_SEAT");observed.add(ballot.seat);
  req(digestShape(ballot.cardDigest)&&ballot.cardDigest===expected,"CARD_BINDING_MISMATCH");
 }
 return copy([...ballots].sort((a,b)=>a.seat<b.seat?-1:a.seat>b.seat?1:0));
}
export function evaluate(card,ballots){
 const rows=normalizeBallots(card,ballots);
 const supporting=rows.filter(v=>v.choice==="support").map(v=>v.seat),dissent=rows.filter(v=>v.choice==="object").map(v=>v.seat),abstaining=rows.filter(v=>v.choice==="abstain").map(v=>v.seat),missing=SEATS.filter(seat=>!rows.some(v=>v.seat===seat));
 const thresholdReached=supporting.length>=2,blocked=dissent.length>0,complete=missing.length===0;
 const status=blocked?"BLOCKED_BY_OBJECTION":!complete?"INCOMPLETE":thresholdReached?"THRESHOLD_REACHED":"UNRESOLVED";
 return {classification:CLASSIFICATION,authority:"NONE",cardDigest:cardDigest(card),supportThreshold:2,thresholdReached,blocked,complete,status,supportingSeats:supporting,dissentSeats:dissent,abstainingSeats:abstaining,missingSeats:missing};
}
export function makeReceipt(card,ballots){
 const normalized=normalizeBallots(card,ballots),payload={schema:RECEIPT_SCHEMA,classification:CLASSIFICATION,authority:"NONE",card:copy(card),ballots:normalized,outcome:evaluate(card,normalized)};
 const receipt={payload,sha256:hash(RECEIPT_DOMAIN,payload)};
 req(Buffer.byteLength(canonical(receipt),"utf8")<=MAX_BYTES,"RECEIPT_BOUND");return receipt;
}
export function verifyReceipt(raw){
 req(typeof raw==="string"&&Buffer.byteLength(raw,"utf8")<=MAX_BYTES,"RECEIPT_BOUND");
 let parsed;try{parsed=JSON.parse(raw)}catch(_){throw Error("MALFORMED_JSON")}
 req(canonical(parsed)===raw,"NONCANONICAL_JSON");
 fields(parsed,["payload","sha256"]);fields(parsed.payload,["schema","classification","authority","card","ballots","outcome"]);
 req(parsed.payload.schema===RECEIPT_SCHEMA&&parsed.payload.classification===CLASSIFICATION&&parsed.payload.authority==="NONE","INVALID_RECEIPT_SCOPE");
 req(digestShape(parsed.sha256),"INVALID_DIGEST");
 const expected=makeReceipt(parsed.payload.card,parsed.payload.ballots);
 req(canonical(expected)===raw,"RECEIPT_RECOMPUTE_MISMATCH");return expected;
}
