const characterData = [
    ["一 · yī · một", [[[54,146],[226,135]]]],
    ["二 · èr · hai", [[[84,93],[196,87]],[[50,192],[230,181]]]],
    ["三 · sān · ba", [[[79,76],[202,69]],[[94,133],[186,128]],[[46,208],[234,196]]]],
    ["十 · shí · mười", [[[54,121],[227,111]],[[141,47],[136,230]]]],
    ["人 · rén · người", [[[144,50],[137,112],[109,170],[53,221]],[[138,109],[166,158],[223,219]]]],
    ["口 · kǒu · miệng", [[[76,82],[84,205]],[[76,82],[207,75],[193,195]],[[84,197],[193,192]]]],
    ["木 · mù · cây", [[[52,105],[228,97]],[[143,45],[138,235]],[[135,106],[104,155],[52,198]],[[143,108],[174,155],[224,197]]]]
];
const picker = document.querySelector("#character-select");
const pad = document.querySelector("#writing-pad");
const ctx = pad.getContext("2d");
const writingStatus = document.querySelector("#writing-status");
let accepted = [];
let trace = [];
let pointer = null;

characterData.forEach(([label], index) => picker.add(new Option(label, index)));
const targetStrokes = () => characterData[Number(picker.value)][1];
const distance = ([x,y], [a,b]) => Math.hypot(x-a,y-b);

function path(points, color, width) {
    if (!points.length) return;
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.moveTo(...points[0]);
    points.slice(1).forEach((point) => ctx.lineTo(...point));
    ctx.stroke();
}

function render() {
    ctx.clearRect(0, 0, 280, 280);
    path([[140,0],[140,280]], "#d8ded8", 1);
    path([[0,140],[280,140]], "#d8ded8", 1);
    const guide = targetStrokes()[accepted.length];
    if (guide) {
        path(guide, "#b9dbc3", 12);
        ctx.fillStyle = "#4a916d";
        ctx.beginPath();
        ctx.arc(...guide[0], 5, 0, 2 * Math.PI);
        ctx.fill();
    }
    accepted.forEach((points) => path(points, "#17563c", 7));
    path(trace, "#267b56", 7);
}

function sample(points) {
    const lengths = points.map((point,i) => i ? distance(points[i-1], point) : 0);
    const total = lengths.reduce((sum, length) => sum + length, 0);
    if (!total) return [];
    const result = [points[0]];
    let segment = 1, before = 0;
    for (let i=1; i<12; i++) {
        const goal = total * i / 12;
        while (segment < lengths.length - 1 && before + lengths[segment] < goal)
            before += lengths[segment++];
        const fraction = lengths[segment] ? (goal - before) / lengths[segment] : 0;
        const start = points[segment-1], end = points[segment];
        result.push(start.map((coordinate,j) => coordinate + (end[j] - coordinate) * fraction));
    }
    return [...result, points.at(-1)];
}

function matches(points, guide) {
    const drawn = sample(points);
    const expected = sample(guide);
    if (!drawn.length || distance(drawn[0], expected[0]) > 43 || distance(drawn.at(-1), expected.at(-1)) > 43)
        return false;
    return drawn.reduce((sum, point, index) => sum + distance(point, expected[index]), 0) / drawn.length <= 34;
}

function point(event) {
    const rect = pad.getBoundingClientRect();
    return [(event.clientX - rect.left) * pad.width / rect.width, (event.clientY - rect.top) * pad.height / rect.height];
}

function reset() {
    accepted = [];
    trace = [];
    pointer = null;
    writingStatus.textContent = `Nét 1/${targetStrokes().length}`;
    render();
}

pad.addEventListener("pointerdown", (event) => {
    if (pointer !== null || accepted.length === targetStrokes().length) return;
    pointer = event.pointerId;
    pad.setPointerCapture(pointer);
    trace = [point(event)];
    render();
});
pad.addEventListener("pointermove", (event) => {
    if (pointer !== event.pointerId) return;
    trace.push(point(event));
    render();
});
pad.addEventListener("pointerup", (event) => {
    if (pointer !== event.pointerId) return;
    pointer = null;
    trace.push(point(event));
    const strokes = targetStrokes();
    if (matches(trace, strokes[accepted.length])) {
        accepted.push(trace);
        writingStatus.textContent = accepted.length === strokes.length
            ? "Đã hoàn thành chữ này."
            : `Đúng nét. Viết nét ${accepted.length + 1}/${strokes.length}.`;
    } else {
        writingStatus.textContent = "Nét chưa đúng. Bắt đầu ở chấm xanh và đi theo nét mẫu.";
    }
    trace = [];
    render();
});
pad.addEventListener("pointercancel", () => { pointer = null; trace = []; render(); });
picker.addEventListener("change", reset);
document.querySelector("#writing-reset").addEventListener("click", reset);
reset();