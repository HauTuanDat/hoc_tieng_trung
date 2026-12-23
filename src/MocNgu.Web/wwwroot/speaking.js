const form = document.querySelector("#speaking-form");
const recordButton = document.querySelector("#record");
const stopButton = document.querySelector("#stop");
const statusText = document.querySelector("#speaking-status");
const resultList = document.querySelector("#speaking-result");
const sampleButton = document.querySelector("[data-speak]");
let session;

function release(active) {
    if (!active) return;
    clearTimeout(active.timer);
    active.stream?.getTracks().forEach((track) => track.stop());
    active.capture?.disconnect();
    active.context?.close().catch(() => {});
}

function wave(active) {
    const data = new DataView(new ArrayBuffer(44 + active.length * 2));
    const ascii = (offset, text) => [...text].forEach((character, i) => data.setUint8(offset + i, character.charCodeAt(0)));
    ascii(0, "RIFF");
    data.setUint32(4, data.byteLength - 8, true);
    ascii(8, "WAVEfmt ");
    data.setUint32(16, 16, true);
    data.setUint16(20, 1, true);
    data.setUint16(22, 1, true);
    data.setUint32(24, active.rate, true);
    data.setUint32(28, active.rate * 2, true);
    data.setUint16(32, 2, true);
    data.setUint16(34, 16, true);
    ascii(36, "data");
    data.setUint32(40, active.length * 2, true);
    let offset = 44;
    for (const chunk of active.chunks) {
        for (const sample of chunk) {
            data.setInt16(offset, Math.max(-1, Math.min(1, sample)) * 32767, true);
            offset += 2;
        }
    }
    return new Blob([data], { type: "audio/wav" });
}

recordButton.addEventListener("click", async () => {
    recordButton.disabled = true;
    sampleButton.disabled = true;
    resultList.replaceChildren();
    window.speechSynthesis?.cancel();
    const active = { chunks: [], length: 0 };
    session = active;
    try {
        if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext)
            throw new Error("unsupported");
        active.context = new AudioContext();
        if (active.context.sampleRate > 48000 || active.context.sampleRate < 8000)
            throw new Error("unsupported");
        active.rate = active.context.sampleRate;
        await active.context.audioWorklet.addModule(form.dataset.worklet);
        active.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } });
        if (session !== active) { release(active); return; }
        active.capture = new AudioWorkletNode(active.context, "mocngu-mic");
        active.context.createMediaStreamSource(active.stream).connect(active.capture);
        const muted = active.context.createGain();
        muted.gain.value = 0;
        active.capture.connect(muted).connect(active.context.destination);
        active.capture.port.onmessage = ({ data }) => {
            if (session !== active) return;
            const chunk = data.subarray(0, active.rate * 30 - active.length);
            if (chunk.length) {
                active.chunks.push(chunk);
                active.length += chunk.length;
            }
        };
        await active.context.resume();
        stopButton.disabled = false;
        statusText.textContent = "Đang thu âm…";
        active.timer = setTimeout(() => stopButton.click(), 30000);
    } catch {
        release(active);
        if (session !== active) return;
        session = null;
        recordButton.disabled = false;
        sampleButton.disabled = false;
        statusText.textContent = "Không mở được mic. Kiểm tra quyền microphone và mở trang qua localhost hoặc HTTPS.";
    }
});

stopButton.addEventListener("click", async () => {
    const active = session;
    if (!active) return;
    session = null;
    stopButton.disabled = true;
    release(active);
    statusText.textContent = "Đang chấm phát âm…";
    const body = new FormData(form);
    body.append("recording", wave(active), "practice.wav");
    try {
        const response = await fetch(form.action, { method: "POST", body });
        if (!response.ok) {
            if (response.status === 429) {
                statusText.textContent = "Bộ chấm đang bận hoặc bạn đã gửi quá nhiều lượt. Hãy thử lại sau.";
                return;
            }
            throw new Error("request");
        }
        const result = await response.json();
        const messages = {
            engine_unavailable: "Máy chủ không khởi động được bộ chấm. Kiểm tra quyền chạy Python.",
            not_installed: "Máy chủ chưa cài bộ chấm phát âm.",
            no_speech: "Chưa phát hiện lời nói. Hãy thu lại.",
            noise_only: "Bản thu có quá nhiều tiếng ồn.",
            too_short: "Bản thu quá ngắn. Hãy thu lại.",
            too_quiet: "Bản thu quá nhỏ. Hãy nói gần mic hơn.",
            timeout: "Bộ chấm xử lý quá lâu. Hãy thử lại."
        };
        statusText.textContent = result.totalScore == null
            ? messages[result.status] ?? (result.syllables?.length ? "Chưa đủ dữ liệu để tính điểm tổng." : "Chưa chấm được bản thu.")
            : `Điểm phát âm: ${result.totalScore}/100.`;
        for (const row of result.syllables ?? []) {
            const item = document.createElement("li");
            item.textContent = [row.target, row.feedback, row.practiceTip].filter(Boolean).join(" · ");
            resultList.append(item);
        }
    } catch {
        statusText.textContent = "Chưa gửi hoặc xử lý được bản thu. Hãy thử lại.";
    } finally {
        recordButton.disabled = false;
        sampleButton.disabled = false;
    }
});

window.addEventListener("pagehide", () => {
    release(session);
    session = null;
});