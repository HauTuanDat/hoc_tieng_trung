"""Pitch and timing evidence for Mandarin pronunciation assessment."""

import numpy as np
from parselmouth import Sound
from scipy.ndimage import median_filter
from scipy.signal import butter, sosfiltfilt


HOP_SECONDS = 0.01


def measure_audio(samples, sample_rate):
    """Track pitch by autocorrelation after attenuating higher formants."""
    low_pass = butter(4, 900, fs=sample_rate, output="sos")
    filtered = sosfiltfilt(low_pass, samples)
    track = Sound(filtered, sample_rate).to_pitch_ac(
        time_step=HOP_SECONDS, pitch_floor=65, pitch_ceiling=550,
        silence_threshold=0.035, octave_jump_cost=0.5,
    )
    times = track.xs()
    pitch = track.selected_array["frequency"].copy()
    pitch[pitch == 0] = np.nan
    low_track = Sound(filtered, sample_rate).to_pitch_ac(
        time_step=HOP_SECONDS, pitch_floor=50, pitch_ceiling=550,
        silence_threshold=0.035, octave_jump_cost=0.5,
    )
    # Fill only gaps with low F0. Prefer the shorter analysis window when it
    # already found a pitch, so quiet final syllables keep their voiced frames.
    low_times = low_track.xs()
    low_indices = np.rint((times - low_times[0]) / HOP_SECONDS).astype(int)
    in_range = (low_indices >= 0) & (low_indices < len(low_times))
    low_pitch = low_track.selected_array["frequency"][np.clip(low_indices, 0, len(low_times) - 1)]
    fill = in_range & ~np.isfinite(pitch) & (low_pitch >= 50) & (low_pitch <= 90)
    pitch[fill] = low_pitch[fill]
    midpoints = np.rint(times * sample_rate).astype(int)
    radius = round(HOP_SECONDS * sample_rate)
    energy = np.array([np.sqrt(np.mean(samples[max(0, center - radius):center + radius] ** 2))
                       for center in midpoints])
    energy_floor = max(0.00035, float(np.quantile(energy, 0.95)) * 0.07)
    return times, pitch, (energy >= energy_floor) | np.isfinite(pitch)


def sentence_boundaries(anchors, times, pitch, edges, energy=None):
    """Choose all cuts together, independently of the lesson text and expected tones."""
    start, end = edges
    voiced = np.isfinite(pitch)
    counts = np.r_[0, np.cumsum(voiced)]
    # Prefer gaps between vowels and abrupt pitch resets. A CTC peak can be
    # near the onset OR the end of a vowel, especially at the start of speech.
    resets = np.zeros(len(times))
    adjacent = np.flatnonzero(voiced[1:] & voiced[:-1]) + 1
    resets[adjacent] = np.clip(np.abs(12 * np.log2(pitch[adjacent] / pitch[adjacent - 1])) / 4, 0, 1)
    previous = np.array([start])
    typical = float(np.median(np.diff(anchors)))
    nucleus = int(np.clip(round(typical * 0.25 / HOP_SECONDS), 5, 9))
    costs = np.zeros(1)
    history = []
    for i in range(len(anchors)):
        if i == len(anchors) - 1:
            cuts, local = np.array([end]), np.zeros(1)
        else:
            left, right = anchors[i:i + 2]
            mid = (left + right) / 2 - min(.045, (right - left) * .18)
            radius = min(0.32, max(0.10, min(typical * 0.55, 0.18), (right - left) * 0.65))
            indices = np.flatnonzero((times > start) & (times < end) & (np.abs(times - mid) <= radius))
            if not len(indices):
                return None
            cuts = times[indices]
            local = ((cuts - mid) / radius) ** 2 + 0.95 * voiced[indices] - 0.8 * resets[indices]
            if energy is not None:
                # A dip between two voiced vowels can mark a boundary even
                # when the pitch tracker never loses the speaker's voice.
                local += .7 * energy[indices] / max(1.e-8, energy[indices].max())
        frames = counts[np.searchsorted(times, cuts)] - counts[np.searchsorted(times, previous)][:, None]
        # Keep a measurable nucleus on both sides when possible. Never invent
        # pitch for unvoiced speech or reuse frames in neighbouring syllables.
        path = costs[:, None] + 0.65 * np.maximum(0, nucleus - frames)
        path[previous[:, None] >= cuts] = np.inf
        parents = path.argmin(axis=0)
        costs = path.min(axis=0) + local
        history.append((previous, parents))
        previous = cuts
    if not np.isfinite(costs[0]):
        return None
    boundaries, index = [end], 0
    for previous, parents in reversed(history):
        index = parents[index]
        boundaries.append(previous[index])
    return boundaries[::-1]


def syllable_spans(anchors, times, pitch, active, *, sentence=False, energy=None):
    """Use CTC token times and nearby dips in voicing or energy to find boundaries."""
    if not anchors or not active.any():
        return []
    first, last = np.flatnonzero(active)[[0, -1]]
    edges = (times[first], times[last] + HOP_SECONDS)
    anchors = np.clip(anchors, *edges)
    if sentence and len(anchors) > 1:
        boundaries = sentence_boundaries(anchors, times, pitch, edges, energy)
        if boundaries is not None:
            return list(zip(boundaries, boundaries[1:]))
    boundaries = [edges[0]]
    for left, right in zip(anchors, anchors[1:]):
        # CTC emissions usually occur after the vowel onset. Searching a little
        # earlier keeps the following syllable out of the first F0 contour.
        midpoint = (left + right) / 2 - min(0.06, (right - left) * 0.20)
        search_width = min((right - left) * 0.47, 0.19)
        candidates = np.flatnonzero(np.abs(times - midpoint) <= search_width)
        if len(candidates):
            distance = np.abs(times[candidates] - midpoint) / max(search_width, HOP_SECONDS)
            cost = 0.55 * distance + 0.4 * active[candidates] + np.isfinite(pitch[candidates])
            midpoint = times[candidates[np.argmin(cost)]]
        boundaries.append(max(boundaries[-1], midpoint))
    boundaries.append(edges[1])
    # A late CTC emission can put the next vowel on the wrong side of a
    # boundary. Reuse an earlier voicing break only when that syllable was
    # otherwise left with too few voiced frames and the previous one survives.
    voiced = np.flatnonzero(np.isfinite(pitch))
    for index in range(1, len(boundaries) - 1):
        split = np.searchsorted(times[voiced], boundaries[index])
        end = np.searchsorted(times[voiced], boundaries[index + 1])
        if end - split >= 5:
            continue
        start = np.searchsorted(times[voiced], max(boundaries[index - 1], boundaries[index] - 0.28))
        local = voiced[start:end]
        gaps = np.flatnonzero(np.diff(local) >= 4) + 1
        for gap in reversed(gaps):
            if start + gap >= split or len(local) - gap < 6:
                continue
            before = times[local[gap - 1]]
            after = times[local[gap]]
            boundary = (before + after) / 2
            first = np.searchsorted(times[voiced], boundaries[index - 1])
            if start + gap - first >= 6 and times[local[-1]] >= boundaries[index] - 0.035:
                boundaries[index] = boundary
                break
    return list(zip(boundaries, boundaries[1:]))


def pitch_contour(times, pitch, span, creaky_activity=None, isolated_third=False):
    if span is None:
        return None
    indices = np.flatnonzero((times >= span[0]) & (times < span[1]) & np.isfinite(pitch))
    if len(indices) < 5:
        return None
    # Unvoiced consonants may separate nuclei. A short creaky break inside a
    # third tone is allowed, while a long gap could mix two different syllables.
    semitones = np.log2(pitch[indices]) * 12
    breaks = (np.diff(indices) > 4) | (np.abs(np.diff(semitones)) > 6)
    runs = [run for run in np.split(np.arange(len(indices)), np.flatnonzero(breaks) + 1) if len(run) >= 4]
    if not runs or max(map(len, runs)) < 5:
        return None
    main = max(range(len(runs)), key=lambda index: len(runs[index]))
    first = last = main
    # Retain either side of a brief break in the same vowel, while rejecting
    # large jumps into a different pitch register.
    def joins(left, right):
        gap = indices[right] - indices[left]
        if isolated_third and 12 < gap <= 30 and left >= 9 and right + 9 < len(indices):
            # A single glottalized third can briefly lose periodicity at its
            # minimum. Both voiced limbs must approach the same low register.
            if (indices[left] - indices[left - 9] == indices[right + 9] - indices[right] == 9
                    and semitones[left - 9] - semitones[left] >= 1
                    and semitones[right + 9] - semitones[right] >= 1
                    and abs(semitones[right] - semitones[left]) <= 2.5):
                return True
        active_break = creaky_activity is not None and gap <= 16 and np.mean(creaky_activity[indices[left]:indices[right]]) >= 0.7
        return (gap <= 12 or active_break) and abs(semitones[right] - semitones[left]) <= 8

    for index in range(main - 1, -1, -1):
        left, right = runs[index][-1], runs[first][0]
        if not joins(left, right):
            break
        first = index
    for index in range(main + 1, len(runs)):
        left, right = runs[last][-1], runs[index][0]
        if not joins(left, right):
            break
        last = index
    merged = semitones[np.concatenate(runs[first:last + 1])]
    smoothed = median_filter(merged, size=3, mode="nearest")
    return np.asarray([np.median(part) for part in np.array_split(smoothed, 5)])


def recover_short_pitch(samples, rate, span):
    """Try a shorter cross-correlation window on a weak isolated vowel."""
    if span is None:
        return None
    lo, hi = span
    signal = samples[round(lo * rate):round(hi * rate)]
    if len(signal) < rate * .055 or np.max(np.abs(signal)) < .00035:
        return None
    track = Sound(signal / np.max(np.abs(signal)), rate).to_pitch_cc(
        time_step=.005, pitch_floor=75, pitch_ceiling=550, silence_threshold=.02)
    f = track.selected_array["frequency"].copy()
    f[(f <= 0) | (track.selected_array["strength"] < .70)] = np.nan
    if np.count_nonzero(np.isfinite(f)) < 8:
        return None
    return pitch_contour(track.xs(), f, (0, hi - lo))


def rhotic_suffix(samples, rate, times, pitch, span):
    """Look for F3 approaching F2 towards the end of a voiced vowel."""
    lo, hi = span
    frames = times[(times >= lo) & (times < hi) & np.isfinite(pitch)]
    if len(frames) < 12:
        return "uncertain"
    track = Sound(samples, rate).to_formant_burg(time_step=HOP_SECONDS)
    ratios = []
    for part in (frames[:len(frames)//3], frames[-len(frames)//3:]):
        pairs = [(track.get_value_at_time(2, t), track.get_value_at_time(3, t)) for t in part]
        valid = [third / second for second, third in pairs if 700 <= second < third <= 4000]
        if len(valid) < 4:
            return "uncertain"
        ratios.append(float(np.median(valid)))
    start, end = ratios
    if end <= 1.40 and start - end >= .12:
        return "supported"
    if end >= 1.65 and end >= start - .05:
        return "weak"
    return "uncertain"


def proportion(value, minimum, full):
    return float(np.clip((value - minimum) / (full - minimum), 0, 1))


def vowel_rhoticity(samples, sample_rate, times, pitch, span):
    """Use the separation of F2 and F3 during the voiced vowel as a cross-check."""
    lo, hi = span
    width = hi - lo
    frames = times[(times >= lo + 0.22 * width) & (times <= hi - 0.20 * width) & np.isfinite(pitch)]
    if len(frames) < 6:
        return None
    track = Sound(samples, sample_rate).to_formant_burg(time_step=HOP_SECONDS)
    ratios = []
    for frame in frames:
        second = track.get_value_at_time(2, frame)
        third = track.get_value_at_time(3, frame)
        if 700 <= second < third <= 4000:
            ratios.append(third / second)
    if len(ratios) < 6:
        return None
    lower, upper = np.quantile(ratios, [0.35, 0.65])
    if upper <= 1.43:
        return "er"
    if lower >= 1.60:
        return "e"
    return None


def grade_neutral_tone(contour, model_tone, previous_voiced, voiced, center, spread, *, relative_db=None):
    """Use relative timing as evidence of reduction, with lexical tones as alternatives."""
    if contour is None:
        return None, "model_only"
    if previous_voiced >= 8 and voiced >= 5:
        ratio = voiced / previous_voiced
        if relative_db is not None and model_tone != 5:
            # A short but loud, strongly inflected lexical tone is ambiguous.
            if ratio <= 0.63 and relative_db >= 0 and np.ptp(contour) >= 3:
                return None, "pitch_uncertain"
            if ratio <= 0.90 and relative_db <= -4 and np.ptp(contour) <= 2.5:
                return 0.82, "close"
        if ratio <= 0.63:
            return 0.88 + 0.12 * (1 - proportion(ratio, 0.3, 0.63)), "close"
        if model_tone in range(1, 5) and ratio >= 0.90:
            alternative = contour_fit(contour, model_tone, center, spread, False)
            if alternative >= 0.75:
                return 0.25, "different"
    if model_tone == 5:
        return 0.84, "close"
    return None, "pitch_uncertain"


def contour_fit(contour, tone, speaker_center, speaker_range, allow_half_third):
    """Return a soft fit against each tone's shape in speaker-relative semitones."""
    start, early, middle, late, end = contour
    bottom = min(early, middle, late)
    if tone == 1:
        level = 1 - proportion(float(np.ptp(contour)), 2.5, 5.8)
        height = 1.0 if speaker_range < 3 else proportion(float(np.mean(contour)) - speaker_center, -4, 0)
        body = 1 - proportion(float(np.ptp(contour[1:4])), 2.2, 4.2)
        settled = ((1 - proportion(abs(late - middle), 0.6, 2.4))
                   * (1 - proportion(abs(end - late), 2.2, 4.5)))
        body_height = 1.0 if speaker_range < 3 else proportion(float(np.mean(contour[1:4])) - speaker_center, -4, 0)
        return max(0.8 * level + 0.2 * height, 0.82 * body * settled * body_height)
    if tone == 2:
        rise = max(end - start, (end - min(start, early, middle)) * 0.85)
        return proportion(rise, 0.5, 3.5)
    if tone == 3:
        dipping = min(proportion(start - bottom, 0.15, 2.5), proportion(end - bottom, 0.15, 2.5))
        lower = min(1 - proportion(float(np.mean(contour)) - speaker_center, 0, 3),
                    1 - proportion(end - start, 0.4, 3.5))
        if speaker_range >= 3:
            low_register = (1 - proportion(float(np.mean(contour)) - speaker_center, -2, 0.5))
            modest_rise = 1 - proportion(end - start, 2.6, 5)
            return max(dipping, (1 if allow_half_third else 0.7) * lower, 0.8 * low_register * modest_rise)
        return dipping
    return proportion(start - end, 0.7, 4.0)


def _lexical_tone_fits(contour, center, spread, allow_half_third=False):
    fits = {tone: contour_fit(contour, tone, center, spread, allow_half_third) for tone in range(1, 5)}
    start, _, middle, late, end = contour
    # Tone 3 can reach a low pitch early and stay there. Tone 4 typically
    # continues falling later into the vowel.
    low_tail = (proportion(start - middle, 3, 6)
                * (1 - proportion(abs(middle - end), 1.5, 3))
                * (1 - proportion(abs(late - end), 0.5, 1.5)))
    fits[3] = max(fits[3], low_tail)
    fits[4] *= 1 - 0.65 * low_tail
    return fits, low_tail


def grade_lexical_tone(contour, expected, model_tone, center, spread, allow_half_third, *, connected=False):
    """Return a score only when pitch and the recognized tone support the same judgment."""
    fits, _ = _lexical_tone_fits(contour, center, spread, allow_half_third)
    if connected:
        # Short vowels in connected speech can have a smaller excursion.
        # Require a sustained direction, and limit credit for a compressed
        # contour. Do this before comparing alternatives, independently of
        # the lesson tone. A flat or reversed contour is still insufficient.
        start, early, middle, late, end = contour
        excursion = max(1.1, min(2.2, spread * 0.25))
        travel = float(np.abs(np.diff(contour)).sum())
        for tone, direction in ((2, 1), (4, -1)):
            change = direction * (end - start)
            sustained = (direction * (middle - start) >= 0.15 and direction * (end - middle) >= 0.15)
            if sustained and change >= excursion and change >= 0.65 * travel:
                fits[tone] = max(fits[tone], min(0.72, 0.50 + 0.12 * (change - excursion)))
        # A smooth rise across three consecutive intervals is stronger
        # evidence than the overall pitch range of the surrounding sentence.
        rise = end - min(start, early)
        if (rise >= 1.1 and end - start >= 0.8 and early >= start - 0.6
                and min(middle - early, late - middle, end - late) >= 0.08):
            fits[2] = max(fits[2], min(0.72, 0.50 + 0.12 * (rise - 1.1)))
        # A brief rebound at the transition to the next syllable can mask
        # a clear fall. Exclude a deep dip with a strong recovery (tone 3).
        if (start > early > middle > late and start - late >= 2.3
                and start - end >= 1.5 and end - late <= 1.5):
            fits[4] = max(fits[4], 0.55)
    pitch_expected = max(fits[tone] for tone in expected)
    pitch_alternative = max(fit for tone, fit in fits.items() if tone not in expected)

    if model_tone in expected:
        if pitch_expected < 0.45 and pitch_alternative >= 0.65:
            return None, "pitch_conflict"
        if pitch_expected >= 0.50:
            return 0.44 + 0.56 * pitch_expected, "close"
    elif model_tone in fits:
        pitch_model = fits[model_tone]
        if pitch_expected >= 0.65 and pitch_expected - pitch_model >= 0.20:
            return None, "pitch_conflict"
        if pitch_model >= 0.65 and pitch_model - pitch_expected >= 0.20:
            score = 0.65 * pitch_expected
            return score, "different" if score < 0.4 else "partial"
    return None, "pitch_uncertain"


def transcription_tone_fits(contour, model_tone, confidence, center, spread):
    if contour is None:
        return {tone: 0.5 + (0.25 if model_tone == tone else 0) for tone in range(1, 6)}

    fits, low_tail = _lexical_tone_fits(contour, center, spread)
    model_weight = 0.42 * confidence * (1 - 0.7 * low_tail)
    return {tone: (1 - model_weight) * fit + model_weight * (model_tone == tone)
            for tone, fit in (fits | {5: 0.5}).items()}


def sentence_prosody(samples, rate, times, pitch, spans, contours, labels, text):
    """Describe observed prominence and pitch. Punctuation alone cannot prescribe a final tone."""
    if len(spans) < 2:
        return {}, 0.0
    ending = text.rstrip(' ”"’」』）)')
    kind = "question" if ending.endswith(("?", "？")) else "exclamation" if ending.endswith(("!", "！")) else "statement"
    observations = []
    for i, ((lo, hi), contour) in enumerate(zip(spans, contours)):
        if contour is None or i not in labels:
            continue
        voiced = times[(times >= lo) & (times < hi) & np.isfinite(pitch)]
        if len(voiced) < 5:
            continue
        # Measure level on voiced frames only so pauses do not look like unstressed syllables.
        half = max(1, round(rate * HOP_SECONDS / 2))
        centers = np.rint(voiced * rate).astype(int)
        frames = samples[np.clip(centers[:, None] + np.arange(-half, half), 0, len(samples) - 1)]
        level = 10 * np.log10(max(1e-10, float(np.mean(frames ** 2))))
        observations.append((i, float(np.median(contour)), level, len(voiced)))
    if len(observations) < 2 or len(observations) * 2 < len(spans):
        return {}, 0.0
    ids, registers, levels, lengths = zip(*observations)
    width = float(np.ptp(registers))
    result = dict(kind=kind, pitch_range=round(width, 1), observed=len(ids), spoken=len(spans))
    if ids[-1] == len(spans) - 1:
        last = contours[ids[-1]]
        result["ending_change"] = round(float(last[-1] - last[0]), 1)
    if len(ids) >= 3:
        # Require two independent cues. Sentence-final lengthening alone is normal.
        strength = (np.asarray(levels) - np.median(levels)) / 3
        duration = np.log2(np.asarray(lengths) / np.median(lengths)) / 0.55
        height = (np.asarray(registers) - np.median(registers)) / 2
        prominence = np.median([strength, duration, height], axis=0)
        best = int(np.argmax(prominence))
        if prominence[best] >= 1:
            result["prominent"] = labels[ids[best]]
        result["phrase_change"] = round(float(np.median(registers[-max(1, len(ids)//3):])
                                              - np.median(registers[:max(1, len(ids)//3)])), 1)
    # Reserve up to two naturalness points for audible variation. Only flag
    # flat delivery if pitch AND level barely vary across a well-covered phrase.
    penalty = 0.0
    if len(ids) >= 4 and len(ids) * 4 >= len(spans) * 3:
        excursion = float(np.ptp(np.concatenate([contours[i] for i in ids])))
        flat = (1 - proportion(excursion, 1, 2.5)) * (1 - proportion(np.ptp(levels), 1.5, 4))
        if flat >= 0.5:
            result["flat"] = True
            penalty = 0.2 * flat
    return result, penalty


def naturalness(times, active, spans, pause_boundaries, *, sentence=False):
    durations = np.array([np.count_nonzero((times >= start) & (times < end) & active) * HOP_SECONDS
                          for start, end in spans])
    if np.count_nonzero(durations >= 0.045) < len(spans) / 2:
        return None, "rhythm_uncertain"
    # Keep a wide speaking-rate range and tolerate sentence-final lengthening.
    pace = float(np.median(durations))
    pace_penalty = max(1 - proportion(pace, 0.045, 0.10), proportion(pace, 0.52, 0.95))
    uneven_penalty = 0.0
    if len(durations) >= 3 and pace > 0:
        uneven_penalty = float(np.mean(np.clip((durations[:-1] / pace - 1.9) / 1.6, 0, 1)))

    pause_penalty = 0.0
    for _, boundary in spans[:-1]:
        split = np.searchsorted(times, boundary)
        previous = np.flatnonzero(active[:split])
        following = np.flatnonzero(active[split:])
        if not len(previous) or not len(following):
            continue
        gap = times[split + following[0]] - times[previous[-1]] - HOP_SECONDS
        threshold = 0.48 if boundary in pause_boundaries else 0.19
        if sentence:
            threshold *= float(np.clip(pace / 0.23, 0.85, 1.6))
        pause_penalty = max(pause_penalty, proportion(gap, threshold, threshold + 0.42))

    penalty = 0.40 * pace_penalty + 0.20 * uneven_penalty + 0.40 * pause_penalty
    if pause_penalty >= 0.35:
        detail = "long_pause"
    elif uneven_penalty >= 0.15 or pace_penalty >= 0.3:
        detail = "uneven_pace"
    else:
        detail = "steady_pace"
    return 1 - penalty, detail
