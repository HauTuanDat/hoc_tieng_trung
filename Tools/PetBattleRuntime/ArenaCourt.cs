using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using QuizApp.Models;
using UnityEngine;

namespace PetBattle;

public partial class PetBattleArenaController
{
    private const int CourtLayer = 30;
    private GameObject _court;
    private Camera _courtCamera, _sceneCamera;
    private SpriteRenderer _landscape, _fireGlow;
    private Sprite _softSpot;
    private readonly Sprite[] _foxFrames = new Sprite[4];
    private readonly List<UnityEngine.Object> _courtAssets = new();
    private readonly List<SpriteRenderer> _petals = new();
    private readonly Dictionary<GameObject, SpriteRenderer> _shadows = new();
    private AudioClip _swish, _hit;
    private int _tier;
    private float _strikeTime = float.NegativeInfinity;
    private bool _playerAttacks;
    private int _oldTarget, _oldVsync;
    private RenderTexture _checkTarget;

    // Run the shipped player offline with -arena-check [-low|-high] [-reduced].
    private IEnumerator CheckCourt()
    {
        Application.runInBackground = true;
        string tag = $"tier{_tier}" + (_match.reduceEffects ? "-reduced" : "");
        string target = Path.Combine(Path.GetTempPath(), "MocNgu-" + tag);
        _checkTarget = new RenderTexture(960, 540, 24);
        _courtCamera.targetTexture = _checkTarget;
        _courtCamera.enabled = false;
        _hudCanvas.renderMode = RenderMode.ScreenSpaceCamera;
        _hudCanvas.worldCamera = _courtCamera;
        _hudCanvas.planeDistance = 1;
        SetCheckLayer(_hudCanvas.transform);
        yield return new WaitForSecondsRealtime(.5f);
        SaveCheckFrame(target + "-question.png");
        int frames = 0;
        float start = Time.realtimeSinceStartup;
        while (Time.realtimeSinceStartup - start < 2f) { frames++; yield return null; }
        float fps = frames / (Time.realtimeSinceStartup - start);
        OnOptionClicked(_match.questions[0].correctIndex);
        bool feedback = _quizPanel.activeSelf && _botHp == maxHp;
        while (_quizPanel.activeSelf) yield return null;
        bool beforeContact = _match.reduceEffects || _botHp == maxHp;
        while (_botHp == maxHp) yield return null;
        SaveCheckFrame(target + "-contact.png");
        bool hit = !_quizPanel.activeSelf && Mathf.Approximately(_botHp, maxHp - _botDamagePerCorrect);
        while (_questionIndex == 0) yield return null;
        OnOptionClicked((_match.questions[1].correctIndex + 1) % 4);
        while (_playerHp == maxHp) yield return null;
        bool ok = feedback && beforeContact && hit && Mathf.Approximately(_playerHp, maxHp - playerDamagePerMistake)
            && _petals.Count == (_match.reduceEffects ? 0 : new[] { 0, 7, 22 }[_tier]);
        UnityEngine.Debug.Log($"COURT CHECK {tag} {(ok ? "PASS" : "FAIL")} fps={fps:F1} background={_landscape.sprite.texture.width} petals={_petals.Count}");
        Application.Quit(ok ? 0 : 1);
    }

    private static void SetCheckLayer(Transform node)
    {
        node.gameObject.layer = CourtLayer;
        foreach (Transform child in node) SetCheckLayer(child);
    }

    private void SaveCheckFrame(string path)
    {
        _courtCamera.Render();
        var previous = RenderTexture.active;
        RenderTexture.active = _checkTarget;
        var image = new Texture2D(_checkTarget.width, _checkTarget.height, TextureFormat.RGB24, false);
        image.ReadPixels(new Rect(0, 0, image.width, image.height), 0, 0);
        image.Apply();
        File.WriteAllBytes(path, image.EncodeToPNG());
        Destroy(image);
        RenderTexture.active = previous;
    }

    private Texture2D LoadCourtTexture(string relativePath)
    {
        var texture = new Texture2D(2, 2, TextureFormat.RGBA32, false);
        _courtAssets.Add(texture);
        if (!texture.LoadImage(File.ReadAllBytes(Path.Combine(Application.streamingAssetsPath, relativePath))))
            throw new IOException("Cannot decode " + relativePath);
        texture.wrapMode = TextureWrapMode.Clamp;
        return texture;
    }

    private Sprite CourtSprite(Texture2D texture, Rect rect, Vector2 pivot, float pixels)
    {
        var sprite = Sprite.Create(texture, rect, pivot, pixels, 0, SpriteMeshType.FullRect);
        _courtAssets.Add(sprite);
        return sprite;
    }

    private SpriteRenderer Decoration(string name, Sprite sprite, int order)
    {
        var go = new GameObject(name);
        go.layer = CourtLayer;
        go.transform.SetParent(_court.transform, false);
        var renderer = go.AddComponent<SpriteRenderer>();
        renderer.sprite = sprite;
        renderer.sortingOrder = order;
        return renderer;
    }

    private void PrepareCourt()
    {
        CloseCourt();
        if (!ArenaCompanion.All.Any(p => p.Id == _match.playerPet) ||
            !ArenaCompanion.All.Any(p => p.Id == _match.botPet)) return;
        _tier = Mathf.Clamp(_match.graphicsTier, 0, 2);
        var width = new[] { 768, 1280, 1672 }[_tier];
        _court = new GameObject("BlossomCourt");
        _sceneCamera = Camera.main;
        _courtCamera = _court.AddComponent<Camera>();
        _courtCamera.orthographic = true;
        _courtCamera.orthographicSize = 2.25f;
        _courtCamera.cullingMask = 1 << CourtLayer;
        _courtCamera.clearFlags = CameraClearFlags.SolidColor;
        _courtCamera.backgroundColor = new Color(.42f, .56f, .66f);
        _courtCamera.transform.position = Vector3.back * 10;
        if (_sceneCamera != null) _sceneCamera.enabled = false;
        _oldVsync = QualitySettings.vSyncCount;
        _oldTarget = Application.targetFrameRate;
        QualitySettings.vSyncCount = 0;
        Application.targetFrameRate = _tier == 0 ? 30 : 60;
        var background = LoadCourtTexture("Arena/court-" + width + ".jpg");
        _landscape = Decoration("Stone court", CourtSprite(background,
            new Rect(0, 0, background.width, background.height), Vector2.one * .5f, background.height), -10);
        _landscape.transform.position = Vector3.forward;

        var soft = new Texture2D(64, 64, TextureFormat.RGBA32, false);
        _courtAssets.Add(soft);
        for (int y = 0; y < 64; y++)
        for (int x = 0; x < 64; x++)
        {
            float a = Mathf.Clamp01(1 - new Vector2(x - 31.5f, y - 31.5f).magnitude / 31.5f);
            soft.SetPixel(x, y, new Color(1, 1, 1, a * a));
        }
        soft.Apply(false, true);
        _softSpot = CourtSprite(soft, new Rect(0, 0, 64, 64), Vector2.one * .5f, 64);
        if (_match.playerPet == "FireFox" || _match.botPet == "FireFox")
        {
            var atlas = LoadCourtTexture("Companions/fire-claw.png");
            for (int i = 0; i < _foxFrames.Length; i++)
            {
                var f = FireClaw.Frames[i];
                _foxFrames[i] = CourtSprite(atlas, new Rect(f.X, atlas.height-f.Y-f.H, f.W, f.H),
                    new Vector2(.5f, .015f), 490);
            }
        }
        if (!_match.reduceEffects)
        {
            int count = new[] { 0, 7, 22 }[_tier];
            for (int i = 0; i < count; i++)
            {
                var petal = Decoration("Petal", _softSpot, i % 3 == 0 ? 5 : 1);
                petal.color = new Color(1, .72f, .81f, .9f);
                _petals.Add(petal);
            }
            if (_tier == 2) _fireGlow = Decoration("Fire reflection", _softSpot, 2);
            if (!_match.muted)
            {
                _swish = AttackSound(false);
                _hit = AttackSound(true);
            }
        }
        _strikeTime = float.NegativeInfinity;
    }

    private AudioClip AttackSound(bool impact)
    {
        var data = FireClaw.Sound(impact);
        var clip = AudioClip.Create(impact ? "Claw hit" : "Claw rush", data.Length, 1, FireClaw.SampleRate, false);
        clip.SetData(data, 0);
        _courtAssets.Add(clip);
        return clip;
    }

    private void AddContactShadow(GameObject pet) =>
        _shadows.Add(pet, Decoration("Contact shadow", _softSpot, 0));

    private IEnumerator CourtStrike(bool playerAttacks, MatchPayload turn)
    {
        _playerAttacks = playerAttacks;
        _strikeTime = Time.unscaledTime;
        yield return new WaitForSecondsRealtime(FireClaw.Launch);
        if (_matchEnded || _match != turn) yield break;
        if (_swish != null) _questionAudio.PlayOneShot(_swish);
        while (Time.unscaledTime - _strikeTime < FireClaw.Contact) yield return null;
        if (!_matchEnded && _match == turn && _hit != null) _questionAudio.PlayOneShot(_hit);
    }

    private void LateUpdate()
    {
        if (_courtCamera == null || _match == null) return;
        float now = Time.unscaledTime, t = now - _strikeTime;
        // Keep both feet inside narrower windows and crop only the outside of the landscape.
        _courtCamera.orthographicSize = Mathf.Max(2.25f, 3.2f / _courtCamera.aspect);
        float height = 2 * _courtCamera.orthographicSize;
        _landscape.transform.localScale = Vector3.one * Mathf.Max(height,
            height * _courtCamera.aspect * _landscape.sprite.rect.height / _landscape.sprite.rect.width);
        foreach (var pair in _shadows)
        {
            bool player = pair.Key == _playerInstance, attacker = player == _playerAttacks;
            Vector3 home = player ? PlayerSpawnPos : BotSpawnPos;
            float direction = player ? 1 : -1;
            float lift = attacker ? FireClaw.Lift(t) : 0;
            float reach = attacker ? FireClaw.Reach(t) : 0;
            float recoil = !attacker && t >= FireClaw.Contact && t < FireClaw.Contact + .27f ?
                Mathf.Sin(Mathf.PI * (t - FireClaw.Contact) / .27f) * .18f : 0;
            var pos = home + Vector3.right * direction * (2.7f * reach - recoil);
            var shadow = pair.Value;
            shadow.transform.position = pos;
            float soften = _tier == 0 ? 0 : lift;
            shadow.transform.localScale = new Vector3(1.68f - .42f * soften, .32f - .08f * soften, 1);
            shadow.color = new Color(.13f, .08f, .10f, .75f - .32f * soften);
            pair.Key.transform.position = pos + Vector3.up * (.43f * lift);
            var render = pair.Key.transform.GetChild(0).GetComponent<SpriteRenderer>();
            if ((player ? _match.playerPet : _match.botPet) == "FireFox")
                render.sprite = _foxFrames[attacker ? FireClaw.Pose(t) : 0];
            float breathe = _match.reduceEffects || _tier == 0 ? 0 : .016f * Mathf.Sin(now * 2.7f + direction);
            render.transform.localScale = new Vector3(1, 1 + breathe - recoil * .25f, 1);
        }
        if (_fireGlow != null)
        {
            float glow = (_playerAttacks ? _match.playerPet : _match.botPet) == "FireFox" && t >= FireClaw.Launch &&
                t < FireClaw.Contact + .25f ? Mathf.Sin(Mathf.PI * (t - FireClaw.Launch) / (FireClaw.Contact + .25f - FireClaw.Launch)) : 0;
            _fireGlow.color = new Color(1, .36f, .04f, glow * .8f);
            _fireGlow.transform.position = _playerAttacks ? BotSpawnPos : PlayerSpawnPos;
            _fireGlow.transform.localScale = new Vector3(2.1f, .55f, 1);
        }
        for (int i = 0; i < _petals.Count; i++)
        {
            float p = Mathf.Repeat(now * (.059f + i % 4 * .009f) + i * .382f, 1);
            var leaf = _petals[i].transform;
            leaf.position = new Vector3(Mathf.Repeat(i * 1.73f + p * 1.9f, 9) - 4.5f + .14f * Mathf.Sin(10 * p + i), 2.5f - p * 4.6f, 0);
            leaf.rotation = Quaternion.Euler(0, 0, 35 + 90 * Mathf.Sin(5 * p + i));
            leaf.localScale = new Vector3(.10f, .038f + .014f * Mathf.Sin(i + 13*p), 1);
        }
        if (_checkTarget != null) _courtCamera.Render();
    }

    private void CloseCourt()
    {
        if (_court == null) return;
        Application.targetFrameRate = _oldTarget;
        QualitySettings.vSyncCount = _oldVsync;
        if (_checkTarget != null)
        {
            _courtCamera.targetTexture = null;
            Destroy(_checkTarget);
            _checkTarget = null;
        }
        if (_sceneCamera != null) _sceneCamera.enabled = true;
        _court.SetActive(false);
        Destroy(_court);
        _court = null;
        _courtCamera = null;
        _fireGlow = null;
        _hit = _swish = null;
        _shadows.Clear();
        _petals.Clear();
        foreach (var item in _courtAssets) Destroy(item);
        _courtAssets.Clear();
    }
}
