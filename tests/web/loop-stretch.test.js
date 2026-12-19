// The loop sampler's sound code, run in Node with no browser: Resample, Stretch and Pro stretch on made-up drums, chords and voices.
// Checks length, pitch, where each hit lands, level, the stereo picture and Keep character. node tests/web/loop-stretch.test.js
const fs=require('fs'), html=fs.readFileSync(require('path').resolve(__dirname,'../../web/semitone-studio.html'),'utf8'), a=html.indexOf("/* ---------- the loop sampler's sound"), b=html.indexOf('/* ---------- loops and Splice Bridge');
if(a<0||b<a){ console.log('FAIL the sound code was not found in the page'); process.exit(1); }
eval(html.slice(a,b)+';globalThis.L={smpResample,smpStretch,smpPV,smpProcess,smpOnsets,smpFFT};');
const sr=44100, ok=(c,m)=>{ console.log((c?'ok   ':'FAIL ')+m); if(!c) process.exitCode=1; };
const sine=(f,n,a=.5)=>Float32Array.from({length:n},(_,i)=>a*Math.sin(2*Math.PI*f*i/sr));
const rms=(x,a,b)=>{ let s=0; for(let i=a;i<b;i++) s+=x[i]*x[i]; return Math.sqrt(s/(b-a)); };
// frequency by fitting: count zero crossings with interpolation
const freq=(x,a,b)=>{ let first=-1,last=-1,n=0; for(let i=a;i<b-1;i++) if(x[i]<0&&x[i+1]>=0){ const t=i+x[i]/(x[i]-x[i+1]); if(first<0) first=t; else n++; last=t; } return n*sr/(last-first); };
// 1 resample
{ const x=sine(1000,sr), y=L.smpResample(x,1.5); const f=freq(y,2000,y.length-2000); ok(Math.abs(y.length-sr/1.5)<2&&Math.abs(f-1500)<.5,'resample 1.5: length '+y.length+', 1000 Hz → '+f.toFixed(2)); let e=0,p=0; for(let i=3000;i<y.length-3000;i++){ const want=.5*Math.sin(2*Math.PI*1500*i/sr); e+=(y[i]-want)**2; p+=want*want; } ok(10*Math.log10(p/e)>70,'resample error '+(10*Math.log10(p/e)).toFixed(1)+' dB below the signal');
  const hi=sine(15000,sr), z=L.smpResample(hi,2); ok(rms(z,2000,z.length-2000)<.003,'speeding up ×2 removes what would fold back (15 kHz left at '+(20*Math.log10(rms(z,2000,z.length-2000)/.3535)).toFixed(0)+' dB)'); }
// 2 stretch on a drum-like click pattern with a tonal tail
{ const n=sr*4, x=new Float32Array(n); const hits=[]; for(let t=0;t<4;t+=.25){ const o=Math.round(t*sr); hits.push(o); for(let i=0;i<sr*.2;i++){ const e=Math.exp(-i/(sr*.03)); x[o+i]+=e*(.8*Math.sin(2*Math.PI*(60+140*Math.exp(-i/400))*i/sr)+(i<200?.3*(Math.random()*2-1):0)); } }
  const on=L.smpOnsets(x,sr); ok(on.length===16||on.length===15,'hits found: '+on.length+' of 16 (the first sits at 0)');
  for(const F of [1.5,2,.75,.5]){ const t0=Date.now(), y=L.smpStretch([x],F,sr)[0]; // find peaks
    const first=(arr,o)=>{ for(let i=Math.max(0,o-800);i<o+3000;i++) if(Math.abs(arr[i]||0)>.3) return i-o; return 1e9; }; const pk=hits.filter(h=>Math.abs(first(y,Math.round(h*F)))<1e8); let worst=0; hits.forEach(h=>{ worst=Math.max(worst,Math.abs(first(y,Math.round(h*F))-first(x,h))); }); let mx=0; for(let i=0;i<y.length;i++) mx=Math.max(mx,Math.abs(y[i])); let step=0, sx=0; for(let i=1;i<y.length;i++) step=Math.max(step,Math.abs(y[i]-y[i-1])); for(let i=1;i<x.length;i++) sx=Math.max(sx,Math.abs(x[i]-x[i-1]));
    ok(pk.length===16&&worst<sr*.003&&Math.abs(y.length-n*F)<2&&mx<=1.05*1.1&&step<=sx*1.05,`stretch ×${F}: ${pk.length} hits, each within ${(worst/sr*1000).toFixed(1)} ms of where it belongs, peak ${mx.toFixed(2)}, sharpest step ${step.toFixed(2)} (source ${sx.toFixed(2)}), ${Date.now()-t0} ms`); } }
// 3 stretch + pro on a chord: frequency kept, level steady
{ const n=sr*3, x=new Float32Array(n); for(const f of [220,277.18,329.63]) for(let i=0;i<n;i++) x[i]+=.2*Math.sin(2*Math.PI*f*i/sr+f);
  console.log('   hits found in a steady chord: '+L.smpOnsets(x,sr).length); for(const mode of ['stretch','pro']) for(const F of [1.5,.7,2]){ const t0=Date.now(), y=L.smpProcess([x],sr,{f:F,semi:0,mode})[0]; const R=[]; for(let i=sr*.2;i<y.length-sr*.2;i+=2205) R.push(rms(y,Math.round(i),Math.round(i)+2205)); const lo=Math.min(...R), hi=Math.max(...R), want=rms(x,sr*.2,n-sr*.2); const R0=[]; for(let i=sr*.2;i<n-sr*.2;i+=2205) R0.push(rms(x,Math.round(i),Math.round(i)+2205)); const rip0=20*Math.log10(Math.max(...R0)/Math.min(...R0));
    // spectrum check: energy at 220 by correlation
    const amp=f=>{ let tot=0, cnt=0; const N=8820; for(let o=Math.round(sr*.3);o+N<y.length-sr*.2;o+=N){ let a=0,b=0; for(let i=0;i<N;i++){ const w=.5-.5*Math.cos(2*Math.PI*i/N); a+=y[o+i]*w*Math.cos(2*Math.PI*f*i/sr); b+=y[o+i]*w*Math.sin(2*Math.PI*f*i/sr); } tot+=4*Math.hypot(a,b)/N; cnt++; } return tot/cnt; };
    ok(Math.abs(y.length-n*F)<2&&20*Math.log10(hi/lo)<rip0+.4&&Math.abs(20*Math.log10((lo+hi)/2/want))<1&&amp(220)>.17&&amp(277.18)>.17&&amp(329.63)>.17&&amp(247)<.01,`${mode} ×${F} on a chord: level ripple ${(20*Math.log10(hi/lo)).toFixed(2)} dB (the chord itself: ${rip0.toFixed(2)}), level ${(20*Math.log10((lo+hi)/2/want)).toFixed(2)} dB, notes ${amp(220).toFixed(3)}/${amp(277.18).toFixed(3)}/${amp(329.63).toFixed(3)} (in: 0.200), between the notes ${amp(247).toFixed(4)}, ${Date.now()-t0} ms`); } }
// 4 pitch
{ const x=sine(440,sr*2); for(const mode of ['stretch','pro']){ const y=L.smpProcess([x],sr,{f:1,semi:3,mode})[0], f=freq(y,sr*.3,y.length-sr*.3); ok(y.length===x.length&&Math.abs(f-440*2**(3/12))<.6,`${mode} +3 semitones: ${f.toFixed(2)} Hz (should be ${(440*2**.25).toFixed(2)}), same length`); }
  const y=L.smpProcess([x],sr,{f:1,semi:-12,mode:'resample'})[0]; ok(Math.abs(y.length-2*x.length)<2&&Math.abs(freq(y,sr*.3,y.length-sr*.3)-220)<.2,'resample −12: an octave down and twice as long');
  const z=L.smpProcess([x],sr,{f:1.25,semi:-2,mode:'pro'})[0]; ok(Math.abs(z.length-x.length*1.25)<2&&Math.abs(freq(z,sr*.3,z.length-sr*.3)-440*2**(-2/12))<.6,'pro: longer ×1.25 and 2 semitones down at once'); }
// 5 keep character: a buzzy voice-like tone with a resonance at 800 Hz, pitched up 5
{ const n=sr*2, src=new Float32Array(n); for(let h=1;h<60;h++) for(let i=0;i<n;i++) src[i]+=.02*Math.sin(2*Math.PI*130*h*i/sr+h)/(1+((130*h-800)/160)**2);
  const band=(y,f0,f1)=>{ let e=0; for(let f=f0;f<f1;f+=20){ let a=0,b=0; const N=8192, o=sr; for(let i=0;i<N;i++){ const w=.5-.5*Math.cos(2*Math.PI*i/N); a+=y[o+i]*w*Math.cos(2*Math.PI*f*i/sr); b+=y[o+i]*w*Math.sin(2*Math.PI*f*i/sr); } e+=a*a+b*b; } return e; };
  const cen=y=>{ let n1=0,d=0; for(let f=300;f<2400;f+=100){ const e=band(y,f,f+100); n1+=e*(f+50); d+=e; } return n1/d; };
  const plain=L.smpProcess([src],sr,{f:1,semi:5,mode:'pro'})[0], kept=L.smpProcess([src],sr,{f:1,semi:5,mode:'pro',formant:true})[0]; const c0=cen(src), c1=cen(plain), c2=cen(kept);
  ok(c1>c0*1.2&&Math.abs(c2-c0)<c0*.08&&Math.abs(c2-c0)<Math.abs(c1-c0)/3,`keep character: the resonance sits at ${c0.toFixed(0)} Hz; pitched up it moves to ${c1.toFixed(0)}; with Keep character it stays at ${c2.toFixed(0)}`); }
// 6 stereo picture: right is left 20 samples late
{ const n=sr*2, l=new Float32Array(n), r=new Float32Array(n); let s=1; for(let i=0;i<n;i++){ s=(s*16807)%2147483647; const v=(s/2147483647-.5)*.2+.2*Math.sin(2*Math.PI*300*i/sr); l[i]=v; } for(let i=20;i<n;i++) r[i]=l[i-20];
  for(const mode of ['stretch','pro']){ const y=L.smpProcess([l,r],sr,{f:1.4,semi:0,mode}); let best=0,bv=-1; for(let d=-60;d<=60;d++){ let c=0; for(let i=sr;i<sr+20000;i++) c+=y[0][i]*y[1][i+d]; if(c>bv){ bv=c; best=d; } } ok(best===20,`${mode}: left and right stay ${best} samples apart (20 in the original)`); } }

console.log(process.exitCode?'FAILED':'all passed');
