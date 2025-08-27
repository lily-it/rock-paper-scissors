/* ======= Animated Neon Background (Canvas) ======= */
const canvas = document.getElementById('bg-canvas');
const ctx = canvas.getContext('2d', { alpha: true });

function resizeCanvas(){
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);

const blobs = Array.from({length: 8}).map((_, i) => ({
  x: Math.random() * canvas.width,
  y: Math.random() * canvas.height,
  r: 140 + Math.random()*160,
  vx: (Math.random() - 0.5) * 0.3,
  vy: (Math.random() - 0.5) * 0.3,
  hue: i % 2 ? 195 : 320 // cyan / magenta
}));

function draw(){
  ctx.clearRect(0,0,canvas.width,canvas.height);

  // subtle vignette
  const g = ctx.createRadialGradient(canvas.width/2, canvas.height/2, 0, canvas.width/2, canvas.height/2, Math.hypot(canvas.width,canvas.height)/1.2);
  g.addColorStop(0, 'rgba(10,10,14,0)');
  g.addColorStop(1, 'rgba(3,3,6,0.9)');
  ctx.fillStyle = g;
  ctx.fillRect(0,0,canvas.width,canvas.height);

  // glowing blobs
  blobs.forEach(b => {
    b.x += b.vx;
    b.y += b.vy;
    if(b.x < -b.r) b.x = canvas.width + b.r;
    if(b.x > canvas.width + b.r) b.x = -b.r;
    if(b.y < -b.r) b.y = canvas.height + b.r;
    if(b.y > canvas.height + b.r) b.y = -b.r;

    const grd = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
    grd.addColorStop(0, `hsla(${b.hue}, 100%, 60%, 0.35)`);
    grd.addColorStop(1, 'hsla(0, 0%, 0%, 0)');
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI*2);
    ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
  });

  requestAnimationFrame(draw);
}
draw();

/* ======= Game Logic ======= */

const MOVES = ['rock', 'paper', 'scissors'];
const WINMAP = { rock: 'scissors', paper: 'rock', scissors: 'paper' };

const els = {
  playerScore: document.getElementById('playerScore'),
  aiScore: document.getElementById('aiScore'),
  draws: document.getElementById('draws'),
  result: document.getElementById('roundResult'),
  history: document.getElementById('history'),
  modeToggle: document.getElementById('modeToggle'),
  resetBtn: document.getElementById('resetBtn'),
  year: document.getElementById('year')
};

els.year.textContent = new Date().getFullYear();

/* Persisted state */
const state = JSON.parse(localStorage.getItem('rps-ai-state') || '{}');
let scores = state.scores || { player: 0, ai: 0, draw: 0 };
let history = state.history || [];
let adaptive = state.adaptive ?? true;
updateUIFromState();

/* Buttons */
document.querySelectorAll('.rps-btn').forEach(btn => {
  btn.addEventListener('click', () => playRound(btn.dataset.move));
});

els.modeToggle.addEventListener('click', () => {
  adaptive = !adaptive;
  els.modeToggle.textContent = `AI: ${adaptive ? 'Adaptive' : 'Random'}`;
  els.modeToggle.setAttribute('aria-pressed', String(adaptive));
  persist();
});

els.resetBtn.addEventListener('click', resetAll);

/* Core round */
function playRound(playerMove){
  const aiMove = adaptive ? chooseAdaptiveMove(history) : chooseRandomMove();

  const outcome = decideOutcome(playerMove, aiMove);
  if(outcome === 'win') scores.player++;
  else if(outcome === 'lose') scores.ai++;
  else scores.draw++;

  const entry = {
    id: cryptoRandomId(),
    player: playerMove,
    ai: aiMove,
    outcome,
    timestamp: Date.now()
  };
  history.unshift(entry);
  history = history.slice(0, 50); // keep last 50

  renderResult(entry);
  renderHistory();
  renderScores();
  persist();
}

function chooseRandomMove(){
  return MOVES[Math.floor(Math.random()*3)];
}

/* Adaptive AI:
   - Uses frequency bias toward countering the player's most common move.
   - Adds a small recency bias to counter the player's last move.
   - Mixes in entropy so it's not completely predictable.
   This mirrors simple but effective strategies commonly discussed in RPS analyses.
*/
function chooseAdaptiveMove(hist){
  if(hist.length === 0) return chooseRandomMove();

  // Frequency of player's moves
  const freq = { rock:0, paper:0, scissors:0 };
  hist.forEach(h => { freq[h.player]++; });
  const mostPlayed = Object.entries(freq).sort((a,b)=>b[1]-a[1])[0][0]; // 'rock'|'paper'|'scissors'

  // Counter to the player's most common
  const counterMost = counterOf(mostPlayed);

  // Small recency bias: counter their last move
  const lastPlayerMove = hist[0].player;
  const counterLast = counterOf(lastPlayerMove);

  // Weighted choice with entropy
  const pool = [];
  // Heavier weight to frequency counter
  pushMany(pool, counterMost, 6);
  // Moderate weight to recency counter
  pushMany(pool, counterLast, 3);
  // Add some randomness: sprinkle all moves
  MOVES.forEach(m => pushMany(pool, m, 2));

  // Occasionally flip strategy after AI losses to avoid being farmed
  const lastOutcome = hist[0].outcome;
  if(lastOutcome === 'lose'){
    // Add weight to move that would BEAT our previous AI move's counter (meta-adjust)
    const lastAi = hist[0].ai;
    pushMany(pool, counterOf(counterOf(lastAi)), 3);
  }

  return pool[Math.floor(Math.random()*pool.length)];
}

function counterOf(move){
  // Returns the move that beats the given move
  for(const [m, beats] of Object.entries(WINMAP)){
    if(beats === move) return m;
  }
  return chooseRandomMove();
}

function decideOutcome(player, ai){
  if(player === ai) return 'draw';
  if(WINMAP[player] === ai) return 'win';
  return 'lose';
}

function renderScores(){
  els.playerScore.textContent = scores.player;
  els.aiScore.textContent = scores.ai;
  els.draws.textContent = scores.draw;
}

function renderResult({ player, ai, outcome }){
  const emoji = { rock:'✊', paper:'🖐️', scissors:'✌️' };
  const label = outcome === 'win' ? 'You win!' : outcome === 'lose' ? 'You lose!' : "It's a draw.";
  const tone = outcome === 'win' ? 'win' : outcome === 'lose' ? 'lose' : 'draw';

  els.result.innerHTML = `
    <strong class="badge ${tone}">${label}</strong>
    &nbsp;You played <strong>${player}</strong> ${emoji[player]} · AI played <strong>${ai}</strong> ${emoji[ai]}.
  `;
}

function renderHistory(){
  els.history.innerHTML = history.map(h => {
    const tone = h.outcome === 'win' ? 'win' : h.outcome === 'lose' ? 'lose' : 'draw';
    const time = new Date(h.timestamp).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'});
    return `
      <li>
        <span>${time}</span>
        <span>You: <strong>${h.player}</strong></span>
        <span>AI: <strong>${h.ai}</strong></span>
        <span class="badge ${tone}">${h.outcome}</span>
      </li>
    `;
  }).join('');
}

/* Helpers */
function pushMany(arr, item, n){ for(let i=0;i<n;i++) arr.push(item); }
function cryptoRandomId(){
  try{
    const bytes = crypto.getRandomValues(new Uint8Array(8));
    return Array.from(bytes).map(b => b.toString(16).padStart(2,'0')).join('');
  }catch{ return Math.random().toString(36).slice(2); }
}

function persist(){
  localStorage.setItem('rps-ai-state', JSON.stringify({ scores, history, adaptive }));
}

function updateUIFromState(){
  renderScores();
  renderHistory();
  els.modeToggle.textContent = `AI: ${adaptive ? 'Adaptive' : 'Random'}`;
  els.modeToggle.setAttribute('aria-pressed', String(adaptive));
}

/* Accessibility: keyboard play */
document.addEventListener('keydown', (e)=>{
  const key = e.key.toLowerCase();
  if(key === 'r') playRound('rock');
  if(key === 'p') playRound('paper');
  if(key === 's') playRound('scissors');
});

/* Reset */
function resetAll(){
  scores = { player: 0, ai: 0, draw: 0 };
  history = [];
  persist();
  updateUIFromState();
  els.result.textContent = 'Scores and history cleared.';
}
