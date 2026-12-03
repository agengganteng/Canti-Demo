// Chord reading and key analysis. Chords are written inside lyrics as [C], [Am7], [F/A].
(function(root){
  const SHARP = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
  const FLAT  = ['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'];
  const BASE = {C:0,D:2,E:4,F:5,G:7,A:9,B:11};
  const pc = (l,a) => (BASE[l] + (a === '#' ? 1 : a === 'b' ? 11 : 0)) % 12;
  const QUALITY = {
    '':[0,4,7], 'maj':[0,4,7], 'm':[0,3,7], 'min':[0,3,7], '5':[0,7], 'dim':[0,3,6], 'aug':[0,4,8], '+':[0,4,8],
    'sus':[0,5,7], 'sus2':[0,2,7], 'sus4':[0,5,7], '7sus4':[0,5,7,10],
    '6':[0,4,7,9], 'm6':[0,3,7,9], '7':[0,4,7,10], '9':[0,4,7,10,2], '11':[0,4,7,10,2,5], '13':[0,4,7,10,2,9],
    'maj7':[0,4,7,11], 'M7':[0,4,7,11], 'maj9':[0,4,7,11,2], 'm7':[0,3,7,10], 'm9':[0,3,7,10,2], 'm11':[0,3,7,10,2,5],
    'mmaj7':[0,3,7,11], 'm7b5':[0,3,6,10], 'dim7':[0,3,6,9], 'add9':[0,4,7,2], 'madd9':[0,3,7,2], '7b9':[0,4,7,10,1], '7#9':[0,4,7,10,3]
  };
  function parse(name){
    const m = /^([A-G])([#b]?)([^/\s]*)(?:\/[A-G][#b]?)?$/.exec(name.trim());
    if (!m || !Object.hasOwn(QUALITY, m[3])) return null;
    const r = pc(m[1], m[2]), iv = QUALITY[m[3]];
    return {name:name.trim(), root:r, q:m[3], tones:iv.map(i => (r+i)%12),
      minor:iv.includes(3) && !iv.includes(4), major:iv.includes(4), dim:iv.includes(3) && iv.includes(6)};
  }
  // Split one lyric line into [{chord, text}] pieces.
  function split(line){
    const out = [{chord:'', text:''}];
    line.split(/(\[[^\]\n]*\])/).forEach(p => {
      if (/^\[[^\]]*\]$/.test(p)) out.push({chord:p.slice(1,-1), text:''});
      else out[out.length-1].text += p;
    });
    return out.filter((s,i) => i || s.text);
  }
  const extract = text => [...String(text).matchAll(/\[([^\]\n]*)\]/g)].map(m => parse(m[1])).filter(Boolean);

  const MODES = {major:[0,2,4,5,7,9,11], minor:[0,2,3,5,7,8,10], mixolydian:[0,2,4,5,7,9,10],
    dorian:[0,2,3,5,7,9,10], lydian:[0,2,4,6,7,9,11], phrygian:[0,1,3,5,7,8,10], harmonic:[0,2,3,5,7,8,11]};
  const fits = (c, tonic, mode) => c.tones.every(t => MODES[mode].includes((t - tonic + 12) % 12));
  const FLAT_KEYS = {major:[5,10,3,8,1], minor:[2,7,0,5,10,3]};
  const noteName = (n, key) => (FLAT_KEYS[key.mode].includes(key.tonic) ? FLAT : SHARP)[n];
  const keyName = k => noteName(k.tonic, k) + (k.mode === 'minor' ? ' minor' : ' mayor');
  function parseKey(s){
    const m = /^\s*([A-Ga-g])([#b]?)\s*(m|min|minor|maj|major|mayor)?\s*$/.exec(s || '');
    return m ? {tonic:pc(m[1].toUpperCase(), m[2]), mode:['m','min','minor'].includes(m[3]) ? 'minor' : 'major'} : null;
  }
  function score(chords, k){
    let s = 0;
    chords.forEach(c => {
      const tonicChord = c.root === k.tonic && (k.mode === 'major' ? !c.minor && !c.dim : !c.major && !c.dim);
      if (fits(c,k.tonic,k.mode)) s += 2;
      else if (k.mode === 'minor' && fits(c,k.tonic,'harmonic')) s += 1.6;
      else if (['major','minor','mixolydian','dorian'].some(m => fits(c,k.tonic,m))) s += .8;
      else s -= .5;
      if (tonicChord) s += 1;
    });
    const isTonic = c => c.root === k.tonic && (k.mode === 'minor' ? c.minor : !c.minor && !c.dim);
    if (isTonic(chords[0])) s += 1.5;
    if (isTonic(chords[chords.length-1])) s += 1;
    return s;
  }
  function detect(chords){
    if (!chords.length) return null;
    const all = [];
    for (let tonic=0; tonic<12; tonic++) for (const mode of ['major','minor']) all.push({tonic,mode,score:score(chords,{tonic,mode})});
    all.sort((a,b) => b.score - a.score);
    const distinct = new Set(chords.map(c => c.root + c.q)).size;
    return {key:all[0], other:all[1], sure:distinct >= 3 && all[0].score - all[1].score >= 1};
  }
  const ROMAN = ['I','bII','II','bIII','III','IV','#IV','V','bVI','VI','bVII','VII'];
  function roman(c, tonic){
    let r = ROMAN[(c.root - tonic + 12) % 12];
    if (c.minor) r = r.toLowerCase();
    const suffix = c.q === 'm7b5' ? 'ø7' : c.dim ? '°' + (c.q === 'dim7' ? '7' : '') : c.q.replace(/^(min|m(?!aj))/,'');
    return r + suffix;
  }
  // Explain one chord inside a key; `next` is the chord that follows it.
  function explain(c, k, next){
    const out = (type, note) => ({chord:c.name, roman:roman(c,k.tonic), type, note});
    if (fits(c,k.tonic,k.mode)) return out('diatonik', 'Chord asli dari ' + keyName(k));
    if (k.mode === 'minor' && fits(c,k.tonic,'harmonic')) return out('harmonik', 'Dari minor harmonik (nada ke-7 dinaikkan)');
    // Secondary dominant: a major/7th chord a fifth above another chord of the key.
    const target = (c.root + 5) % 12, degree = (target - k.tonic + 12) % 12;
    const domLike = c.major && !['maj7','M7','maj9'].includes(c.q) && degree !== 0 && MODES[k.mode].includes(degree);
    const targetName = noteName(target,k);
    if (domLike && next && next.root === target) return out('dominan sekunder', `Dominan sekunder: mengantar ke ${next.name}`);
    const from = (k.mode === 'major' ? ['minor','mixolydian','dorian','lydian','phrygian'] : ['major','dorian','phrygian','mixolydian','lydian'])
      .find(m => fits(c,k.tonic,m));
    if (from){
      const label = {major:'mayor', minor:'minor', mixolydian:'Mixolydian', dorian:'Dorian', lydian:'Lydian', phrygian:'Phrygian'}[from];
      return out('modal interchange', `Modal interchange: dipinjam dari ${noteName(k.tonic,k)} ${label}`);
    }
    if (domLike) return out('dominan sekunder', `Kemungkinan dominan sekunder (menuju ${targetName})`);
    return out('luar kunci', 'Di luar kunci: bisa chord kromatik atau pindah kunci');
  }
  function analyse(text, manualKey){
    const chords = extract(text);
    if (!chords.length) return null;
    const manual = parseKey(manualKey), guess = detect(chords), key = manual || guess.key;
    const seen = new Map();
    chords.forEach((c,i) => {
      const e = explain(c, key, chords[i+1]);
      const old = seen.get(c.name);
      if (!old || (e.type === 'dominan sekunder' && chords[i+1]?.root === (c.root+5)%12)) seen.set(c.name, e);
    });
    return {key, keyName:keyName(key), manual:!!manual, sure:guess.sure, otherName:keyName(guess.other), chords:[...seen.values()]};
  }
  root.Teori = {parse, split, extract, detect, analyse, parseKey, keyName};
})(typeof window === 'undefined' ? globalThis : window);
