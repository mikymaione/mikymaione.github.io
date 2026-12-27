const toDefaults = (unparsedDefaults) =>
    unparsedDefaults.split(",").reduce(
        (defaults, option) => {
            const [key, value] = option.split("=").map((s) => s.trim().toLowerCase());
            const num = Number(value);
            if (!num || num <= 0) return defaults;
            switch (key) {
                case "d": return { ...defaults, duration: num };
                case "o": return { ...defaults, octave: num };
                case "b": return { ...defaults, beat: num };
                default: return defaults;
            }
        },
        { duration: 4, octave: 6, beat: 63 }
    );

const toMelody = (melody, defaults) => {
    const semitones = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
    const middleC = 261.63;
    const noteRe = /^(?<duration>\d*)(?<dot0>\.?)(?<note>[a-gp])(?<acc>[#_]?)(?<dot1>\.?)(?<octave>\d*)(?<dot2>\.?)$/i;

    return melody.split(",").reduce((acc, unparsedNote) => {
        const tok = unparsedNote.trim();
        if (!tok) return acc;

        const match = tok.match(noteRe);
        if (!match) return acc;

        const g = match.groups;
        const duration = Number(g.duration) || defaults.duration;
        const octave = g.octave ? Number(g.octave) : defaults.octave;
        const dot = Boolean(g.dot0 || g.dot1 || g.dot2);
        const rawNote = g.note.toLowerCase();

        acc.push({
            duration: (240 / defaults.beat / duration) * (dot ? 1.5 : 1),
            frequency:
                rawNote === "p"
                    ? 0
                    : middleC * 2 ** (octave - 4 + (semitones[rawNote] + (g.acc ? 1 : 0)) / 12),
        });
        return acc;
    }, []);
};

const parseRtttl = (rtttl) => {
    const [, unparsedDefaults, unparsedMelody] = rtttl.split(":", 3);
    if (!unparsedDefaults || !unparsedMelody) return [];
    return toMelody(unparsedMelody, toDefaults(unparsedDefaults));
};

const VOLUME = 0.06;
let currentAudio = null;

function stopRtttl() {
    if (currentAudio) {
        currentAudio.close().catch(() => { });
        currentAudio = null;
    }
}

function playRtttl(rtttl) {
    if (!rtttl) return;

    const melody = parseRtttl(rtttl);
    if (!melody.length) return;

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    const audio = new AudioCtx();
    if (audio.state === "suspended") audio.resume();

    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = "square";
    gain.gain.value = 0;
    oscillator.connect(gain);
    gain.connect(audio.destination);

    oscillator.onended = () => {
        if (currentAudio === audio) stopRtttl();
    };

    let time = audio.currentTime;
    oscillator.start(time);
    melody.forEach(({ duration, frequency }) => {
        if (frequency > 0) {
            oscillator.frequency.setValueAtTime(frequency, time);
            gain.gain.setValueAtTime(VOLUME, time);
            const gap = Math.min(duration * 0.1, 0.02);
            gain.gain.setValueAtTime(0, time + duration - gap);
        } else {
            gain.gain.setValueAtTime(0, time);
        }
        time += duration;
    });
    oscillator.stop(time);

    currentAudio = audio;
}

document.addEventListener("DOMContentLoaded", () => {
    const img = document.getElementById("thePlayer");
    const caption = document.getElementById("playerDescription");
    const dataEl = document.getElementById("playersData");
    if (!img) return;

    if (dataEl) {
        const players = JSON.parse(dataEl.textContent || "[]");
        if (players.length) {
            const p = players[Math.floor(Math.random() * players.length)];
            img.src = `images/players/${p.id}.png`;
            img.alt = p.copyright || p.id;
            if (caption) caption.textContent = p.copyright || "";
            if (p.jingle) {
                img.dataset.jingle = p.jingle;
            } else {
                delete img.dataset.jingle;
            }
        }
    }

    const trigger = () => {
        if (currentAudio) {
            stopRtttl();
            return;
        }
        playRtttl(img.dataset.jingle);
    };

    img.addEventListener("click", trigger);
    img.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            trigger();
        }
    });
});