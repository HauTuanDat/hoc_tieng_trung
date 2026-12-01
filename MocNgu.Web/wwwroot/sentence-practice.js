const sentenceForm = document.querySelector("#sentence-form");
if (sentenceForm) {
    const answer = sentenceForm.querySelector("#sentence-answer");
    const tiles = sentenceForm.querySelectorAll("[data-tile]");
    tiles.forEach((tile) => tile.addEventListener("click", () => {
        answer.value += tile.dataset.tile;
        tile.disabled = true;
    }));
    sentenceForm.addEventListener("reset", () => tiles.forEach((tile) => { tile.disabled = false; }));
}