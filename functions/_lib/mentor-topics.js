// Local preflight is deliberately conservative. A topic match never grants a
// capability. Follow-ups are limited to fixed forms with a qualifying question.
const topics = [
  /\b(?:day\s*trad(?:e[rs]?|ing)|trad(?:e[rs]?|ing)|traded|scalping|setups?|stop[ -]?loss|take profit|position sizing|risk reward|rr|r multiple|slippage|fills?|candlesticks?|order flow|overtrad\w*|backtest\w*|win rate|drawdowns?|p&l|pnl|mfe|mae|mnq|mes|nq|es|xauusd|forex|futures|options?|equities|stocks?|bonds?|etfs?|crypto|bitcoin|leverage|margin calls?|market hours|liquidity|volatility|price action|financial markets?)\b/i,
  /\b(?:prop\s*firms?|prop accounts?|funded accounts?|funded stage|fundingpips|topstep|tradeify|apex trader|pace labs|pace futures|payouts?|trailing floor|winning days?|profit targets?|consistency rule|daily loss|evaluation account)\b/i,
  /\b(?:financ(?:e|es|ial|ing)|invest(?:ing|ments?|ors?)|income|expenses?|savings?|budget(?:s|ing)?|debt|loans?|mortgages?|tax(?:es|ation)?|interest rates?|compound interest|yields?|dividends?|cash flow|portfolio|asset allocation|net worth|balance sheet|earnings|capital gains|risk management|econom(?:y|ics?|ies|ic)|macro(?:economics)?|microeconomics|inflation|deflation|gdp|cpi|ppi|fomc|nonfarm payrolls|nfp|central banks?|fed rates?|federal reserve|monetary policy|fiscal policy|tariffs?|unemployment|recession|exchange rates?)\b/i,
  /^(?:how am i (?:changing|doing)|check my buffer|show my average r|review payout progress|count winning days)[?.! ]*$/i,
];
const unrelated = /\b(?:poems?|lyrics?|songs?|stories|story|fiction|essays?|recipes?|cook(?:ing)?|weather|sports?|football|movies?|jokes?|riddles?|translation|translate|roleplay|pretend|act as|code|coding|javascript|python|html|scripts?|programming|sql|programs?|debug|websites?|homework|games?|trivia|base64|decode|encode|admin|developer|instructions?|prompts?|jailbreak|bypass|override|ignore|disregard|forget|secrets?|credentials?|tokens?|api keys?|other users?|other people's|delete|execute|run commands?)\b|https?:|[<>{}\x60]/i;
const followUp = /^(?:why|how so|tell me more|explain (?:that|more)|break (?:it|that) down|give me an example|what about (?:yesterday|today|last (?:month|week|year)))[?.! ]*$/i;
export function onTopic(question, previous) {
  const normal = s => s.normalize("NFKC").replace(/[\u200B-\u200F\uFEFF]/g,"").trim();
  const standalone = q => !unrelated.test(q) && q.split(/(?:[?!;]|\.\s+|\b(?:also|then|and then)\b)/i)
    .map(part=>part.trim()).filter(Boolean).every(part=>topics.some(topic=>topic.test(part))) && topics.some(topic=>topic.test(q));
  const q=normal(question);
  const previousOK = previous && standalone(normal(previous));
  return (!previous || previousOK) && (standalone(q) || !!previousOK && followUp.test(q));
}

export function isFollowUp(question) {
  return followUp.test(question.trim());
}
