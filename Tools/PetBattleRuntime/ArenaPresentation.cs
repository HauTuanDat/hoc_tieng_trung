using System.Collections;
using UnityEngine;
using UnityEngine.InputSystem;
using UnityEngine.Networking;
using UnityEngine.UI;

namespace PetBattle;

public partial class PetBattleArenaController
{
    private Text _instructionText;
    private Text _hintText;
    private Button _replayButton;
    private Text _replayLabel;
    private AudioSource _questionAudio;
    private AudioClip _sample;
    private bool _waitingForAudio;
    private bool _audioBusy;
    private int _audioGeneration;

    private void BuildHud()
    {
        Font font = Font.CreateDynamicFontFromOSFont(new[] { "Microsoft YaHei", "SimSun", "Segoe UI" }, 24);
        if (font == null) font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
        var root = new GameObject("BattleCanvas");
        _hudCanvas = root.AddComponent<Canvas>();
        _hudCanvas.renderMode = RenderMode.ScreenSpaceOverlay;
        _hudCanvas.sortingOrder = 100;
        var scaler = root.AddComponent<CanvasScaler>();
        scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
        scaler.referenceResolution = new Vector2(1280, 720);
        scaler.screenMatchMode = CanvasScaler.ScreenMatchMode.Expand;
        root.AddComponent<GraphicRaycaster>();
        _questionAudio = root.AddComponent<AudioSource>();
        _questionAudio.playOnAwake = false;
        _questionAudio.spatialBlend = 0;

        var panelColor = new Color(0.07f, 0.13f, 0.13f, 0.96f);
        var pale = new Color(0.80f, 0.89f, 0.84f);
        var topLeft = new Vector2(0, 1);
        var topRight = Vector2.one;
        var topCenter = new Vector2(0.5f, 1);
        CreateHpPanel(root.transform, "PlayerHealth", font, topLeft, topLeft, topLeft,
            new Vector2(16, -16), new Color(0.25f, 0.75f, 0.46f), out _playerNameText, out _playerHpText, out _playerHpFill);
        CreateHpPanel(root.transform, "BotHealth", font, topRight, topRight, topRight,
            new Vector2(-16, -16), new Color(0.88f, 0.32f, 0.29f), out _botNameText, out _botHpText, out _botHpFill);
        Fit(_playerNameText, 13);
        Fit(_botNameText, 13);
        CreateButton(root.transform, "ExitButton", "Thoát trận", font, topCenter, topCenter, topCenter,
            new Vector2(0, -16), new Vector2(150, 46), new Color(0.32f, 0.15f, 0.15f)).onClick.AddListener(OnExitClicked);

        var bottom = new Vector2(0.5f, 0);
        var panel = CreatePanel(root.transform, "QuizPanel", Vector2.zero, new Vector2(1, 0), bottom,
            new Vector2(0, 12), new Vector2(-28, 338), panelColor).transform;

        Text Band(string name, string text, int size, float y, float height, float right = -20) =>
            Fit(CreateText(panel, name, text, font, size, FontStyle.Normal, topLeft, topRight, topCenter,
                new Vector2(0, -y), new Vector2(0, height), pale, TextAnchor.MiddleLeft), right: right);

        _questionHeaderText = Band("Round", "Đang tải trận…", 21, 10, 30, -198);
        _timerText = Band("Clock", "", 24, 10, 30);
        _timerText.rectTransform.anchorMin = topRight;
        _timerText.rectTransform.offsetMin = new Vector2(-175, _timerText.rectTransform.offsetMin.y);
        _timerText.alignment = TextAnchor.MiddleRight;
        _instructionText = Band("Instruction", "", 22, 42, 30);
        _questionPromptText = Band("Prompt", "", 37, 74, 52, -217);
        _questionPromptText.color = Color.white;
        _hintText = Band("Hint", "", 18, 127, 30);
        _feedbackText = Band("Feedback", "", 19, 287, 32, -224);
        var shortcuts = Band("Keyboard", "Phím 1–4 để chọn", 17, 287, 32);
        shortcuts.rectTransform.anchorMin = topRight;
        shortcuts.rectTransform.offsetMin = new Vector2(-210, shortcuts.rectTransform.offsetMin.y);
        shortcuts.alignment = TextAnchor.MiddleRight;

        _replayButton = CreateButton(panel, "Replay", "Nghe lại · Space", font, topRight, topRight, topRight,
            new Vector2(-20, -81), new Vector2(182, 40), new Color(0.22f, 0.40f, 0.31f));
        _replayLabel = Fit(_replayButton.GetComponentInChildren<Text>(), 11, -8, 8);
        _replayButton.onClick.AddListener(PlayQuestionAudio);
        _replayButton.gameObject.SetActive(false);
        _optionButtons = new Button[4];
        _optionTexts = new Text[4];
        for (int index = 0; index < 4; index++)
        {
            int option = index;
            float left = (index % 2) * 0.5f;
            float top = index < 2 ? -160 : -224;
            var button = CreateButton(panel, $"Option{index + 1}", "", font, new Vector2(left, 1),
                new Vector2(left + 0.5f, 1), topCenter, new Vector2(0, top), new Vector2(-30, 56),
                new Color(0.16f, 0.22f, 0.34f, 0.96f));
            var label = Fit(button.GetComponentInChildren<Text>(), 13, -12, 12);
            label.alignment = TextAnchor.MiddleLeft;
            label.fontSize = 23;
            label.resizeTextMaxSize = 23;
            button.onClick.AddListener(() => OnOptionClicked(option));
            _optionButtons[index] = button;
            _optionTexts[index] = label;
        }

        var center = new Vector2(0.5f, 0.5f);
        _resultOverlay = CreatePanel(root.transform, "ResultOverlay", center, center, center, Vector2.zero,
            new Vector2(490, 185), panelColor);
        _resultBannerText = Fit(CreateText(_resultOverlay.transform, "Result", "", font, 30, FontStyle.Bold,
            Vector2.zero, Vector2.one, center, Vector2.zero, Vector2.zero, Color.white, TextAnchor.MiddleCenter), 16);
        _resultOverlay.SetActive(false);
    }

    private static Text Fit(Text text, int min = 14, float right = -20, float left = 20)
    {
        var rect = text.rectTransform;
        rect.offsetMin = new Vector2(left, rect.offsetMin.y);
        rect.offsetMax = new Vector2(right, rect.offsetMax.y);
        text.resizeTextForBestFit = true;
        text.resizeTextMinSize = min;
        text.resizeTextMaxSize = text.fontSize;
        text.raycastTarget = false;
        return text;
    }

    private void ReadKeyboard()
    {
        var keyboard = Keyboard.current;
        if (keyboard == null) return;
        if (keyboard.spaceKey.wasPressedThisFrame) PlayQuestionAudio();
        if (keyboard.digit1Key.wasPressedThisFrame || keyboard.numpad1Key.wasPressedThisFrame) OnOptionClicked(0);
        else if (keyboard.digit2Key.wasPressedThisFrame || keyboard.numpad2Key.wasPressedThisFrame) OnOptionClicked(1);
        else if (keyboard.digit3Key.wasPressedThisFrame || keyboard.numpad3Key.wasPressedThisFrame) OnOptionClicked(2);
        else if (keyboard.digit4Key.wasPressedThisFrame || keyboard.numpad4Key.wasPressedThisFrame) OnOptionClicked(3);
    }

    private void PlayQuestionAudio()
    {
        if (_match == null || _matchEnded || _isResolvingTurn || _audioBusy ||
            !_match.questions[_questionIndex].hasAudio) return;
        _audioBusy = true;
        _replayButton.interactable = false;
        _replayLabel.text = "Đang phát…";
        StartCoroutine(PlaySample(_questionIndex, _audioGeneration));
    }

    private IEnumerator PlaySample(int question, int generation)
    {
        if (_sample == null)
        {
            using var request = UnityWebRequestMultimedia.GetAudioClip($"http://127.0.0.1:{_bridgePort}/audio/{question}", AudioType.WAV);
            request.timeout = 5;
            yield return request.SendWebRequest();
            if (generation != _audioGeneration) yield break;
            if (request.result == UnityWebRequest.Result.Success) _sample = DownloadHandlerAudioClip.GetContent(request);
        }

        if (_sample == null)
        {
            _feedbackText.text = "Chưa phát được âm thanh. Bấm Nghe lại để thử lại.";
        }
        else
        {
            _feedbackText.text = "";
            _questionAudio.clip = _sample;
            _questionAudio.Play();
            yield return new WaitForSecondsRealtime(_sample.length);
            if (generation != _audioGeneration) yield break;
            if (_waitingForAudio)
            {
                _waitingForAudio = false;
                _questionDeadline = Time.realtimeSinceStartupAsDouble + _questionTimer;
                foreach (var button in _optionButtons) button.interactable = true;
            }
        }

        _audioBusy = false;
        _replayButton.interactable = true;
        _replayLabel.text = "Nghe lại · Space";
    }

    private void StopQuestionAudio()
    {
        _audioGeneration++;
        _audioBusy = false;
        _waitingForAudio = false;
        _questionAudio.Stop();
        _questionAudio.clip = null;
        if (_sample != null) Destroy(_sample);
        _sample = null;
    }

    private static string PetReaction(string pet, bool pleased) => pet switch
    {
        "Dragon" => pleased ? "Rồng lửa giương cánh" : "Rồng lửa cúi đầu",
        "Frog" => pleased ? "Ếch bật lên" : "Ếch chụm người",
        _ => pleased ? "Thỏ cà rốt nhảy vui" : "Thỏ cà rốt rụt người"
    };

    private void React(string pet, GameObject instance, bool pleased)
    {
        if (!_match.reduceEffects && instance != null)
            StartCoroutine(AnimateReaction(pet, instance.transform, pleased));
    }

    private static IEnumerator AnimateReaction(string pet, Transform body, bool pleased)
    {
        Vector3 origin = body.position;
        Vector3 scale = body.localScale;
        Quaternion rotation = body.rotation;
        Vector3 forward = body.forward;
        const float duration = 0.6f;
        for (float time = 0; time < duration && body != null; time += Time.unscaledDeltaTime)
        {
            float curve = Mathf.Sin(Mathf.PI * time / duration);
            if (!pleased)
            {
                switch (pet)
                {
                    case "Dragon":
                        body.rotation = rotation * Quaternion.Euler(19f * curve, -10f * curve, 0);
                        break;
                    case "Frog":
                        body.localScale = Vector3.Scale(scale, new Vector3(1f + 0.10f * curve, 1f - 0.24f * curve, 1f));
                        break;
                    default:
                        body.position = origin - forward * (0.10f * curve);
                        body.rotation = rotation * Quaternion.Euler(10f * curve, 0, 14f * curve);
                        break;
                }
            }
            else switch (pet)
            {
                case "Dragon":
                    body.position = origin + forward * (0.22f * curve);
                    body.rotation = rotation * Quaternion.Euler(-12f * curve, 0, 8f * curve);
                    break;
                case "Frog":
                    body.position = origin + Vector3.up * (0.35f * curve * curve);
                    body.localScale = Vector3.Scale(scale, new Vector3(1f, 1f + 0.14f * curve, 1f));
                    break;
                default:
                    body.position = origin + Vector3.up * (0.16f * curve);
                    body.rotation = rotation * Quaternion.Euler(0, 0, -11f * curve);
                    break;
            }
            yield return null;
        }
        if (body == null) yield break;
        body.SetPositionAndRotation(origin, rotation);
        body.localScale = scale;
    }
}
