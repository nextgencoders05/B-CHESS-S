// Evaluate a confirmed move against its previous legal position. The move history
// identifies individual pieces even when several slots share the same artwork.
function influencerVoiceFacts(game, history, roster, prior, current) {
  const m = history.at(-1);
  const enemy = game.turn();
  const before = new Chess(game.header().FEN);
  // chess.js 0.10 does not expose a before-FEN on verbose moves.
  for (const previous of history.slice(0, -1)) before.move(previous);

  function forSide(position, side) {
    const fen = position.fen().split(' ');
    if (fen[1] !== side) fen[3] = '-';
    fen[1] = side;
    return new Chess(fen.join(' '));
  }
  function attacks(position, side) {
    return forSide(position, side).moves({verbose:true}).filter(move => move.captured);
  }
  const oldAttacks = attacks(before, m.color);
  const attacksNow = attacks(game, m.color);
  const ownTargets = attacksNow.filter(move => move.from === m.to);
  const newlyThreatened = attacksNow.filter(move => !oldAttacks.some(old => old.to === move.to));
  const major = type => ['n','b','r','q'].includes(type);
  const oldActorTargets = oldAttacks.filter(move => move.from === m.from);
  const targets = new Set(ownTargets.map(move => move.to));
  const directCheck = ownTargets.some(move => move.captured === 'k');
  const checked = game.in_check();
  const fork = targets.size >= 2;
  const earlier = history.slice(0,-1);
  const first = !earlier.some(move => move.from === m.from || move.to === m.from ||
    (/[kq]/.test(move.flags) && (move.flags.includes('k')?'f':'d')+(move.color==='w'?'1':'8') === m.from));
  const sideOf = square => Number(square[1]) < 3 ? 'w' : 'b';
  const actor = prior[m.from]?.character_id;
  const last = earlier.at(-1);
  const lastOwn = earlier.at(-2);
  const gaveCheck = move => !!move && /[+#]/.test(move.san);
  return function match(rule) {
    const own = rule.side === m.color && rule.speaker === actor;
    const sameSide = rule.side === m.color;
    const assigned = Object.entries(roster).some(([sq,p]) => sideOf(sq) === rule.side && p.character_id === rule.speaker);
    switch(rule.event) {
      case 'kingcheckorcapture':
        return own && m.piece === 'k' && !!m.captured ||
          !sameSide && checked && roster['e'+(enemy==='w'?1:8)]?.character_id === rule.speaker;
      case 'queenimmobile': {
        const afterSide = forSide(game, rule.side);
        const beforeSide = forSide(before, rule.side);
        return Object.entries(current).some(([square, piece]) => {
          if (piece.character_id !== rule.speaker || game.get(square)?.type !== 'q' ||
              game.get(square).color !== rule.side) return false;
          const from = square === m.to && m.piece === 'q' ? m.from : square;
          return before.get(from)?.type === 'q' && before.get(from).color === rule.side &&
            beforeSide.moves({square:from}).length > 0 && afterSide.moves({square}).length === 0;
        });
      }
      case 'first': return own && first;
      case 'firstpromotion': {
        if (rule.side === 'w' && rule.speaker === 'custom:kisthenics') {
          if (!own || m.piece !== 'p') return false;
          if (m.promotion) return true;
          return first && !earlier.some(previous => previous.color === m.color &&
            previous.piece === 'p' && roster[previous.from]?.character_id === rule.speaker);
        }
        return own && (first || !!m.promotion);
      }
      case 'threatened': return !sameSide && newlyThreatened.some(move => current[move.to]?.character_id === rule.speaker);
      case 'piececheck': return own && directCheck && checked;
      case 'fork': return own && fork;
      case 'forkmajor': return own && (fork || major(m.captured));
      case 'majorfork': return own && fork && ownTargets.some(move => major(move.captured));
      case 'majororcheck': return own && (directCheck && checked || ownTargets.some(move =>
        major(move.captured) && !oldActorTargets.some(old => old.to === move.to)));
      case 'queenlost': return !sameSide && assigned && m.captured === 'q';
      case 'win': return sameSide && roster['e'+(rule.side==='w'?1:8)]?.character_id === rule.speaker && game.in_checkmate();
      case 'repeatcheck': return !sameSide && checked && gaveCheck(lastOwn) && roster['e'+(enemy==='w'?1:8)]?.character_id === rule.speaker;
      case 'kingreply': return !sameSide && m.piece === 'k' && last?.piece === 'q' && gaveCheck(last) &&
        prior[last.to]?.character_id === rule.speaker && attacks(before,last.color).some(move=>move.from===last.to && move.captured==='k');
      default: return undefined;
    }
  };
}
