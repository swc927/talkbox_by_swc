// TalkBox by SWC - Front end only speech app
// No keys. Uses Web Speech API for playback.
// Optional recording uses display media capture to save tab audio.

const textInput = document.getElementById('textInput');
const voiceSelect = document.getElementById('voiceSelect');
const styleSelect = document.getElementById('styleSelect');
const rate = document.getElementById('rate');
const pitch = document.getElementById('pitch');
const volume = document.getElementById('volume');
const rateVal = document.getElementById('rateVal');
const pitchVal = document.getElementById('pitchVal');
const volumeVal = document.getElementById('volumeVal');

const speakBtn = document.getElementById('speakBtn');
const stopBtn = document.getElementById('stopBtn');
const surpriseBtn = document.getElementById('surpriseBtn');
const recordBtn = document.getElementById('recordBtn');
const downloads = document.getElementById('downloads');

const synth = window.speechSynthesis;

let voices = [];
function loadVoices(){
  voices = synth.getVoices().sort((a,b)=> a.name.localeCompare(b.name));
  voiceSelect.innerHTML = '';
  voices.forEach((v,i)=>{
    const opt = document.createElement('option');
    // Try to infer gender and locale hints from name
    const tags = [];
    if(v.lang) tags.push(v.lang);
    if(/male|david|george|daniel|arthur|fred/i.test(v.name)) tags.push('male');
    if(/female|susan|zira|victoria|samantha|karen|moira|serena|martha|allison|ava/i.test(v.name)) tags.push('female');
    opt.textContent = `${v.name}${tags.length ? ' · ' + tags.join(' ') : ''}`;
    opt.value = i;
    voiceSelect.appendChild(opt);
  });
}
loadVoices();
synth.onvoiceschanged = loadVoices;

// UI bindings
[rate, pitch, volume].forEach(inp=>{
  const out = document.getElementById(inp.id + 'Val');
  const update = ()=> out.textContent = parseFloat(inp.value).toFixed(2);
  inp.addEventListener('input', update);
  update();
});

styleSelect.addEventListener('change', ()=> applyStylePreset(styleSelect.value));
surpriseBtn.addEventListener('click', randomiseAll);
speakBtn.addEventListener('click', ()=> speak(textInput.value.trim()));
stopBtn.addEventListener('click', ()=> synth.cancel());
recordBtn.addEventListener('click', recordAndDownload);

// Presets
function applyStylePreset(style){
  const set = (r,p)=>{ rate.value=r; pitch.value=p;
    rate.dispatchEvent(new Event('input')); pitch.dispatchEvent(new Event('input')); };
  switch(style){
    case 'warm': set(0.95,0.9); break;
    case 'calm': set(0.9,0.95); break;
    case 'energetic': set(1.25,1.2); break;
    case 'news': set(1.05,0.95); break;
    case 'lullaby': set(0.8,1.1); break;
    case 'sing': set(1.0,1.0); break;
    default: set(1.0,1.0);
  }
}

function randomiseAll(){
  if(voices.length){
    voiceSelect.selectedIndex = Math.floor(Math.random()*voices.length);
  }
  // Random pleasant ranges
  rate.value = (0.85 + Math.random()*0.6).toFixed(2);
  pitch.value = (0.8 + Math.random()*0.6).toFixed(2);
  volume.value = (0.7 + Math.random()*0.3).toFixed(2);
  rate.dispatchEvent(new Event('input'));
  pitch.dispatchEvent(new Event('input'));
  volume.dispatchEvent(new Event('input'));
  const styles = ['default','warm','calm','energetic','news','lullaby'];
  styleSelect.value = styles[Math.floor(Math.random()*styles.length)];
}

// Core speak
function speak(text){
  if(!text){
    alert('Please enter some text.');
    return;
  }
  synth.cancel();

  const chosen = voices[voiceSelect.value] || voices[0];
  const r = parseFloat(rate.value);
  const p = parseFloat(pitch.value);
  const v = parseFloat(volume.value);

  if(styleSelect.value === 'sing'){
    singSpeak(text, chosen, v);
    return;
  }

  const utt = new SpeechSynthesisUtterance(text);
  if(chosen) utt.voice = chosen;
  utt.rate = r; utt.pitch = p; utt.volume = v;
  utt.onend = ()=>{ /* finished */ };
  utt.onerror = (e)=> console.error('TTS error', e);
  synth.speak(utt);
}

// Singing effect by chunking words and modulating pitch
function singSpeak(text, voice, volume){
  const words = text.split(/\s+/).filter(Boolean);
  if(!words.length) return;
  const scale = [0, 2, 4, 5, 7, 9, 11, 12]; // major degrees
  let step = Math.floor(Math.random()*7);
  words.forEach((w,i)=>{
    const utt = new SpeechSynthesisUtterance(w + (i < words.length-1 ? ' ' : ''));
    if(voice) utt.voice = voice;
    const basePitch = 0.9;
    const semitone = scale[step % scale.length];
    const pitchFactor = Math.pow(2, semitone/12) * basePitch;
    utt.pitch = Math.min(2, Math.max(0, pitchFactor));
    utt.rate = 0.95 + Math.sin(i*0.7)*0.08; // gentle wobble
    utt.volume = volume;
    utt.onend = ()=>{
      step += 1 + (Math.random() < 0.25 ? 1 : 0);
    };
    synth.speak(utt);
  });
}

// Recording using display media with audio to capture tab output
async function recordAndDownload(){
  const text = textInput.value.trim();
  if(!text){
    alert('Please enter some text to speak and record.');
    return;
  }
  try{
    const stream = await navigator.mediaDevices.getDisplayMedia({
      video:true, audio:true
    });
    // Ask user to choose "This tab" with sound in browser prompt for best result
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9,opus' });
    const chunks = [];
    recorder.ondataavailable = e => { if(e.data.size) chunks.push(e.data); };
    recorder.onstop = ()=>{
      const blob = new Blob(chunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const stamp = new Date().toISOString().replace(/[:.]/g,'_');
      a.download = `talkbox_recording_${stamp}.webm`;
      a.textContent = 'Download recording';
      a.className = 'download-link';
      downloads.innerHTML = '';
      downloads.appendChild(a);
      // Stop all tracks
      stream.getTracks().forEach(t=>t.stop());
    };

    // Start recording then speak, stop when done
    recorder.start();
    const totalMs = estimateSpeechMs(text, parseFloat(rate.value));
    speak(text);
    // Stop after estimated time with buffer
    setTimeout(()=>{
      if(recorder.state !== 'inactive') recorder.stop();
    }, totalMs + 800);
  }catch(err){
    console.error(err);
    alert('Recording was not started. Please allow tab capture with audio when prompted.');
  }
}

function estimateSpeechMs(text, rate){
  // crude estimate, words per minute baseline 160
  const words = text.split(/\s+/).filter(Boolean).length;
  const wpm = 160 * rate;
  const minutes = words / Math.max(60, wpm);
  return minutes * 60 * 1000;
}

// Load a few demo lines for first time users
if(!localStorage.getItem('talkbox_demo_done')){
  textInput.value = "Hello there. This is TalkBox by SWC. Write your script, pick a voice, and press Speak. Try Surprise me for a quick setup.";
  localStorage.setItem('talkbox_demo_done','1');
}

// Neutral voice
;(() => {
  const field = id => document.getElementById(id);
  const control = field('toolExtra');
  control.addEventListener('click', () => {
    const values = {"rate": 1, "pitch": 1, "volume": 1};
    for (const [key, value] of Object.entries(values)) {
      const input = field(key);
      input.value = value;
      input.dispatchEvent(new Event('input', {bubbles: true}));
      input.dispatchEvent(new Event('change', {bubbles: true}));
    }
  });
})();
