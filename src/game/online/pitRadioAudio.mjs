// Receiver-only "pit wall" effect. Never connect the local microphone here.
// SDP, transfer, permissions and the PTT state machine belong to the caller.
export const PIT_RADIO_FILTER = Object.freeze({
  highPassHz: 330,
  lowPassHz: 3100,
  presenceHz: 1450,
  presenceDb: 2.5,
  compressorThresholdDb: -22,
  compressorRatio: 3,
});

const disconnect = node => { try { node?.disconnect(); } catch {} };
const attempt = action => { try { return Promise.resolve(action()).catch(() => false); } catch { return Promise.resolve(false); } };

export function createPitRadioAudio({audio, windowRef=globalThis, onPlaybackBlocked}={}) {
  if (!audio) throw new TypeError('An audio element is required for pit-radio playback');
  let stream=null, context=null, nodes=[], voiceGain=null;
  let unlocked=false, blocked=false, receiving=false, closed=false;
  const beeps=new Set();
  audio.autoplay=true;
  audio.playsInline=true;
  audio.setAttribute?.('playsinline','');
  audio.muted=true;

  function routeOutput() {
    // Mute the native path before the graph can make any sound. If Web Audio
    // can't run (including iOS interruptions), the same remote stream plays
    // directly via the element. Neither path captures or saves audio.
    const filtered=!!voiceGain&&context?.state==='running';
    const audible=unlocked&&!blocked&&!closed;
    audio.muted=!audible||filtered;
    if (voiceGain) voiceGain.gain.setValueAtTime(audible && filtered ? .93 : 0, context.currentTime);
  }

  function playNative() {
    if (!stream || !unlocked || closed) return Promise.resolve(false);
    const target=stream;
    return attempt(()=>audio.play()).then(result=>{
      if (result===false && !closed && target===stream && !audio.muted) onPlaybackBlocked?.();
      return result!==false;
    });
  }

  function resetGraph() {
    for (const node of nodes) disconnect(node);
    nodes=[];
    voiceGain=null;
  }

  function connectGraph() {
    resetGraph();
    if (stream && context && context.state!=='closed') {
      try {
        const {highPassHz,lowPassHz,presenceHz,presenceDb,compressorThresholdDb,compressorRatio}=PIT_RADIO_FILTER;
        const source=context.createMediaStreamSource(stream);
        const high=context.createBiquadFilter(),low=context.createBiquadFilter(),presence=context.createBiquadFilter();
        const compressor=context.createDynamicsCompressor(),volume=context.createGain();
        nodes=[source,high,low,presence,compressor,volume];
        high.type='highpass'; high.frequency.value=highPassHz; high.Q.value=.66;
        low.type='lowpass'; low.frequency.value=lowPassHz; low.Q.value=.64;
        presence.type='peaking'; presence.frequency.value=presenceHz; presence.Q.value=.75; presence.gain.value=presenceDb;
        compressor.threshold.value=compressorThresholdDb; compressor.knee.value=18;
        compressor.ratio.value=compressorRatio; compressor.attack.value=.008; compressor.release.value=.14;
        volume.gain.value=0;
        source.connect(high); high.connect(low); low.connect(presence);
        presence.connect(compressor); compressor.connect(volume); volume.connect(context.destination);
        voiceGain=volume;
      } catch {
        resetGraph();
      }
    }
    routeOutput();
  }

  function stopBeeps() {
    for (const job of beeps) {
      try { job.osc.stop(); } catch {}
      disconnect(job.osc); disconnect(job.volume);
    }
    beeps.clear();
  }

  function tick(open) {
    if (!unlocked || blocked || !stream || !voiceGain || context?.state!=='running') return;
    try {
      const current=context.currentTime,duration=open ? .030 : .042;
      const osc=context.createOscillator(),volume=context.createGain();
      const job={osc,volume};beeps.add(job);
      osc.type='triangle';
      osc.frequency.setValueAtTime(open?1050:760,current);
      osc.frequency.linearRampToValueAtTime(open?830:570,current+duration);
      volume.gain.setValueAtTime(.0001,current);
      volume.gain.linearRampToValueAtTime(open ? .036 : .024,current+.003);
      volume.gain.exponentialRampToValueAtTime(.0001,current+duration);
      osc.onended=()=>{beeps.delete(job);disconnect(osc);disconnect(volume);};
      osc.connect(volume);volume.connect(context.destination);
      osc.start(current);osc.stop(current+duration+.006);
    } catch {}
  }

  return {
    // Call from the existing explicit enable/audio button, without awaiting
    // anything first: Safari requires native media/context unlock gestures.
    unlock() {
      if (closed) return Promise.resolve(false);
      unlocked=true;
      const Ctor=windowRef.AudioContext||windowRef.webkitAudioContext;
      if (!context && typeof Ctor==='function') {
        try {
          context=new Ctor();
          context.onstatechange=()=>{
            if (closed) return;
            routeOutput();
            if (!audio.muted) void playNative();
          };
          connectGraph();
        } catch { context=null; }
      }
      routeOutput();
      const resume=context?.state!=='running'&&context?attempt(()=>context.resume()):Promise.resolve(true);
      const native=playNative();
      return Promise.all([resume,native]).then(([,ok])=>{
        if (closed) return false;
        routeOutput();
        return (context?.state==='running'&&(!stream||!!voiceGain))||ok;
      });
    },
    setStream(remote) {
      if (closed || remote===stream) return;
      stream=remote||null;
      audio.srcObject=stream;
      if (!stream) { receiving=false;stopBeeps();audio.pause?.(); }
      connectGraph();
      void playNative();
    },
    // The click is presentation only. Signals and ICE/RTP don't arrive in
    // order, so don't gate remote syllables on optional open/close messages.
    setReceiving(value) {
      if (closed || receiving===!!value) return;
      receiving=!!value;
      tick(receiving);
    },
    setBlocked(value) {
      if (closed || blocked===!!value) return;
      blocked=!!value;
      if (blocked) stopBeeps();
      routeOutput();
      if (!audio.muted) void playNative();
    },
    idle() {
      if (closed) return;
      unlocked=false;
      stopBeeps();routeOutput();audio.pause?.();
      if (context?.state==='running') void attempt(()=>context.suspend());
    },
    close() {
      if (closed) return;
      closed=true;unlocked=false;blocked=true;receiving=false;stream=null;
      stopBeeps();resetGraph();
      audio.muted=true;audio.pause?.();audio.srcObject=null;
      if (context) {
        context.onstatechange=null;
        if (context.state!=='closed') void attempt(()=>context.close());
        context=null;
      }
    },
  };
}
