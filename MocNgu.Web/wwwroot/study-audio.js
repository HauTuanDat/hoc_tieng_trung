document.querySelectorAll("[data-speak]").forEach((button) => {
    button.addEventListener("click", () => {
        const status = button.parentElement.querySelector(".audio-status");
        if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
            status.textContent = "Trình duyệt chưa hỗ trợ đọc mẫu.";
            return;
        }
        window.speechSynthesis.cancel();
        const speech = new SpeechSynthesisUtterance(button.dataset.speak);
        speech.lang = "zh-CN";
        speech.onerror = (event) => {
            if (event.error !== "canceled" && event.error !== "interrupted")
                status.textContent = "Chưa phát được mẫu. Kiểm tra giọng tiếng Trung của trình duyệt.";
        };
        status.textContent = "";
        window.speechSynthesis.speak(speech);
    });
});