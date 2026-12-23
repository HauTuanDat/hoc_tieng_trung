function toUtf8Hex(text) {
    const clean = (text || "").replace(/[0-9]+$/, "").trim().normalize("NFC");
    const head = clean.includes("(") ? clean.split("(")[0].trim() : (clean.includes("（") ? clean.split("（")[0].trim() : clean);
    const bytes = new TextEncoder().encode(head);
    return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}

let activeAudio = null;

function fallbackBrowserSpeak(text, slow, status) {
    if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
        if (status) status.textContent = "Trình duyệt chưa hỗ trợ đọc mẫu.";
        return;
    }
    window.speechSynthesis.cancel();
    const speech = new SpeechSynthesisUtterance(text);
    speech.lang = "zh-CN";
    speech.rate = slow ? 0.65 : 0.95;
    speech.onerror = (event) => {
        if (status && event.error !== "canceled" && event.error !== "interrupted")
            status.textContent = "Chưa phát được mẫu. Kiểm tra giọng tiếng Trung của trình duyệt.";
    };
    if (status) status.textContent = "";
    window.speechSynthesis.speak(speech);
}

document.querySelectorAll(".listening-player audio").forEach(player => {
    player.addEventListener("play", () => window.speechSynthesis?.cancel());
});

document.querySelectorAll("[data-speak]").forEach((button) => {
    button.addEventListener("click", () => {
        const text = (button.dataset.speak || "").trim();
        const slow = button.dataset.slow === "true";
        const status = button.parentElement?.querySelector(".audio-status");
        if (!text) return;
        const recording = button.parentElement?.querySelector("audio");
        if (recording && !recording.error) {
            recording.playbackRate = slow ? 0.75 : 1;
            recording.currentTime = 0;
            recording.play().catch(() => fallbackBrowserSpeak(text, slow, status));
            return;
        }

        if (activeAudio) {
            try { activeAudio.pause(); activeAudio.currentTime = 0; } catch {}
            activeAudio = null;
        }
        if ("speechSynthesis" in window) {
            window.speechSynthesis.cancel();
        }

        const hex = toUtf8Hex(text);
        if (hex.length > 0 && hex.length <= 36) {
            const wavUrl = `/vocab-media/audio/hsk1/${hex}${slow ? "_slow" : ""}.wav`;
            const audio = new Audio(wavUrl);
            activeAudio = audio;
            if (status) status.textContent = "";
            audio.onerror = () => fallbackBrowserSpeak(text, slow, status);
            audio.play().catch(() => fallbackBrowserSpeak(text, slow, status));
            return;
        }
        fallbackBrowserSpeak(text, slow, status);
    });
});
