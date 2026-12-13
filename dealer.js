'use strict';
// The dealer maximizes expected chip profit across all occupied hands.
// Future draws use the current remaining shoe distribution with replacement;
// it is re-evaluated after every actual draw.
function dealerDecision(dealerCards, hands, shoe) {
  const counts = Array(11).fill(0);
  for (const card of shoe) counts[card.rank === 'A' ? 1 : ['J','Q','K'].includes(card.rank) ? 10 : Number(card.rank)]++;
  const remaining = shoe.length;
  const totalOf = cards => {
    let total = 0, aces = 0;
    for (const card of cards) { if (card.rank === 'A') {total += 11; aces++;} else total += ['J','Q','K'].includes(card.rank) ? 10 : Number(card.rank); }
    while (total > 21 && aces) {total -= 10; aces--;}
    return [total, aces > 0];
  };
  const targets = hands.filter(hand => hand.bet).map(hand => {
    const [total] = totalOf(hand.cards);
    return {total, bet:hand.bet, natural:hand.cards.length === 2 && total === 21};
  });
  const utility = total => targets.reduce((sum, hand) => {
    if (hand.total > 21) return sum + hand.bet;
    if (hand.natural) return sum - hand.bet * 1.5;
    if (total > 21 || hand.total > total) return sum - hand.bet;
    if (hand.total < total) return sum + hand.bet;
    return sum;
  }, 0);
  const memo = new Map();
  function best(total, soft) {
    if (total >= 21 || !remaining) return utility(total);
    const key = `${total}:${soft}`;
    if (memo.has(key)) return memo.get(key);
    const stay = utility(total);
    let hit = 0;
    for (let value = 1; value <= 10; value++) {
      if (!counts[value]) continue;
      let next = total + (value === 1 ? 11 : value), nextSoft = soft + (value === 1 ? 1 : 0);
      while (next > 21 && nextSoft > 0) {next -= 10; nextSoft--;}
      hit += counts[value] / remaining * best(next, nextSoft > 0 ? 1 : 0);
    }
    const result = Math.max(stay, hit); memo.set(key, result); return result;
  }
  const [total, hasSoftAce] = totalOf(dealerCards);
  if (total >= 21 || !remaining) return {hit:false, standValue:utility(total), hitValue:utility(total)};
  const standValue = utility(total);
  let hitValue = 0;
  for (let value = 1; value <= 10; value++) {
    if (!counts[value]) continue;
    let next = total + (value === 1 ? 11 : value), soft = Number(hasSoftAce) + (value === 1 ? 1 : 0);
    while (next > 21 && soft) {next -= 10;soft--;}
    hitValue += counts[value] / remaining * best(next, soft ? 1 : 0);
  }
  return {hit:hitValue > standValue + 1e-9, standValue, hitValue};
}
if (typeof module !== 'undefined') module.exports = {dealerDecision};
