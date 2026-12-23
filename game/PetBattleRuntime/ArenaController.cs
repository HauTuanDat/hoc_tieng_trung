using System;
using System.Collections;
using System.Linq;
using System.Text;
using UnityEngine;
using UnityEngine.Networking;
using UnityEngine.UI;
using QuizApp.Models;

namespace PetBattle;

public partial class PetBattleArenaController : MonoBehaviour
{
	[Serializable]
	private class QuestionPayload
	{
		public string prompt;

		public string explanation;

		public string questionText;

		public string[] options;

		public int correctIndex;

		public bool hasAudio = false;
	}

	[Serializable]
	private class MatchPayload
	{
		public string matchId = "";

		public string playerName;

		public string level;

		public string mode;

		public string playerPet;

		public string botPet;

		public QuestionPayload[] questions;

		public string lessonTitle = "";

		public int questionSeconds = 0;

		public bool isPractice = false;

		public bool reduceEffects = false;
		public int graphicsTier = 1;
		public bool muted = false;
	}

	[Serializable]
	private class MatchResultPayload
	{
		public bool completed;

		public bool aborted;

		public bool scoreEligible;

		public int correctCount;

		public int totalAnswered;

		public int durationSeconds;

		public bool playerWon;
	}

	[Header("Prefabs")]
	public GameObject carrotPrefab;

	public GameObject dragonPrefab;

	public GameObject frogPrefab;

	public GameObject fxGreenHitPrefab;

	[Header("Combat Settings")]
	public float maxHp = 100f;

	public float playerDamagePerMistake = 20f;

	public float questionTimeLimit = 60f;

	private Vector3 PlayerSpawnPos => _courtCamera == null ? new Vector3(-3.147f, 2.966f, 3.769f) : new Vector3(-1.85f, -.38f, 0);

	private Vector3 BotSpawnPos => _courtCamera == null ? new Vector3(-3.95f, 2.966f, 2.457f) : new Vector3(1.85f, -.38f, 0);

	private int _bridgePort = -1;

	private bool _standbyMode;

	private string _lastMatchId = string.Empty;

	private Canvas _hudCanvas;

	private MatchPayload _match;

	private int _questionIndex;

	private int _correctCount;

	private int _totalAnswered;

	private float _playerHp;

	private float _botHp;

	private float _botDamagePerCorrect = 5f;

	private float _questionTimer;

	private float _matchElapsed;

	private bool _isResolvingTurn;

	private bool _matchEnded;
	private PracticeRound _practice;
	private bool Untimed => _match.isPractice && _match.questionSeconds == 0;

	private GameObject _playerInstance;

	private GameObject _botInstance;

	private Animator _playerAnimator;

	private Animator _botAnimator;

	private string _playerIdleState;

	private string _playerAttackState;

	private string _botIdleState;

	private string _botAttackState;

	private Text _botNameText;

	private Text _botHpText;

	private UnityEngine.UI.Image _botHpFill;

	private Text _playerNameText;

	private Text _playerHpText;

	private UnityEngine.UI.Image _playerHpFill;

	private Text _timerText;

	private Text _questionHeaderText;

	private Text _questionPromptText;

	private Text _feedbackText;

	private UnityEngine.UI.Button[] _optionButtons;

	private Text[] _optionTexts;

	private GameObject _resultOverlay;

	private Text _resultBannerText;

	private double _questionDeadline;

	private void Start()
	{
		_playerHp = maxHp;
		_botHp = maxHp;
		_bridgePort = ParsePortArg();
		_standbyMode = HasArg("-standby");
		BuildHud();
		if (_hudCanvas != null)
		{
			_hudCanvas.gameObject.SetActive(!_standbyMode);
		}
		StartCoroutine(InitializeMatchRoutine());
	}

	private void Update()
	{
		if (!_matchEnded && _match != null && !_isResolvingTurn)
		{
			ReadKeyboard();
			if (_isResolvingTurn || _waitingForAudio) return;
			_matchElapsed += Time.unscaledDeltaTime;
			if (Untimed) return;
			_questionTimer = (float)GetQuestionSecondsLeft();
			if (_questionTimer < 0f)
			{
				_questionTimer = 0f;
			}
			if (_timerText != null)
			{
				int num = Mathf.CeilToInt(_questionTimer);
				_timerText.text = $"{num} giây";
				_timerText.color = num <= 10 ? new Color(1f, .72f, .55f) : Color.white;
			}
			if (_questionTimer <= 0f)
			{
				StartLockedTurn(answeredCorrectly: false, timedOut: true);
			}
		}
	}

	private static bool HasArg(string flag)
	{
		return Environment.GetCommandLineArgs().Any((string a) => string.Equals(a, flag, StringComparison.OrdinalIgnoreCase));
	}

	private static int ParsePortArg()
	{
		string[] commandLineArgs = Environment.GetCommandLineArgs();
		for (int i = 0; i < commandLineArgs.Length - 1; i++)
		{
			if (string.Equals(commandLineArgs[i], "-mocnguPort", StringComparison.OrdinalIgnoreCase) && int.TryParse(commandLineArgs[i + 1], out var result))
			{
				return result;
			}
		}
		return -1;
	}

	private IEnumerator InitializeMatchRoutine()
	{
		if (_bridgePort > 0)
		{
			while (true)
			{
				using (UnityWebRequest req = UnityWebRequest.Get($"http://127.0.0.1:{_bridgePort}/match"))
				{
					yield return req.SendWebRequest();
					if (req.result == UnityWebRequest.Result.Success && req.responseCode == 200)
					{
						var payload = JsonUtility.FromJson<MatchPayload>(req.downloadHandler.text);
						if (payload?.questions?.Length > 0 && payload.matchId != _lastMatchId)
						{
							_match = payload;
							_lastMatchId = payload.matchId;
							break;
						}
					}
				}
				if (!_standbyMode)
				{
					Application.Quit();
					yield break;
				}
				yield return new WaitForSecondsRealtime(0.15f);
			}
		}
		if (_match == null || _match.questions == null || _match.questions.Length == 0)
		{
			_match = CreateFallbackMatch();
		}
		BeginLoadedMatch();
	}

	private void BeginLoadedMatch()
	{
		_playerHp = maxHp;
		_botHp = maxHp;
		int num = ((_match?.questions == null || _match.questions.Length == 0) ? 1 : _match.questions.Length);
		_botDamagePerCorrect = maxHp / (float)num;
		_correctCount = 0;
		_totalAnswered = 0;
		_matchElapsed = 0f;
		_matchEnded = false;
		_practice = _match.isPractice ? new PracticeRound(num) : null;
		_retryButton.gameObject.SetActive(false);
		_doneButton.gameObject.SetActive(false);
		_resultBannerText.rectTransform.offsetMin = new Vector2(18, 0);
		_isResolvingTurn = false;
		if (_playerInstance != null)
		{
			UnityEngine.Object.Destroy(_playerInstance);
		}
		if (_botInstance != null)
		{
			UnityEngine.Object.Destroy(_botInstance);
		}
		if (_resultOverlay != null)
		{
			_resultOverlay.SetActive(value: false);
		}
		if (_hudCanvas != null)
		{
			_hudCanvas.gameObject.SetActive(value: true);
		}
		PrepareCourt();
		SpawnPets();
		UpdateHpUi();
		ShowQuestion(0);
		if (_bridgePort < 0 && HasArg("-arena-check")) StartCoroutine(CheckCourt());
	}

	private static MatchPayload CreateFallbackMatch()
	{
		MatchPayload matchPayload = new MatchPayload();
		matchPayload.playerName = "Player";
		matchPayload.level = "HSK 1";
		matchPayload.mode = "HanziToMeaning";
		matchPayload.playerPet = "FireFox";
		matchPayload.botPet = "GoldPhoenix";
		if (HasArg("-arena-check"))
		{
			matchPayload.graphicsTier = HasArg("-low") ? 0 : HasArg("-high") ? 2 : 1;
			matchPayload.reduceEffects = HasArg("-reduced");
			matchPayload.muted = true;
		}
		matchPayload.questions = new QuestionPayload[2]
		{
			new QuestionPayload
			{
				prompt = "你好",
				explanation = "nǐ hǎo",
				questionText = "Chọn nghĩa đúng:",
				options = new string[4] { "Xin chào", "Tạm biệt", "Cảm ơn", "Xin lỗi" },
				correctIndex = 0
			},
			new QuestionPayload
			{
				prompt = "谢谢",
				explanation = "xièxie",
				questionText = "Chọn nghĩa đúng:",
				options = new string[4] { "Không có gì", "Cảm ơn", "Tạm biệt", "Xin mời" },
				correctIndex = 1
			}
		};
		return matchPayload;
	}

	private void SpawnPets()
	{
		_playerInstance = SpawnPet(_match.playerPet, PlayerSpawnPos, BotSpawnPos, "PlayerPet", out _playerAnimator, out _playerIdleState, out _playerAttackState);
		_botInstance = SpawnPet(_match.botPet, BotSpawnPos, PlayerSpawnPos, "BotPet", out _botAnimator, out _botIdleState, out _botAttackState);
		_playerNameText.text = _match.playerName + " • " + PetName(_match.playerPet);
		_botNameText.text = "Bot • " + PetName(_match.botPet);
	}

	private static string PetName(string id) => ArenaCompanion.All.FirstOrDefault(pet => pet.Id == id)?.Name ?? id;
	private Texture2D _portraits;
	private readonly System.Collections.Generic.Dictionary<string, Sprite> _sprites = new();

	private Sprite Portrait(ArenaCompanion pet)
	{
		if (_sprites.TryGetValue(pet.Id, out var sprite)) return sprite;
		if (_portraits == null)
		{
			var path = System.IO.Path.Combine(Application.streamingAssetsPath, "Companions", "portraits.png");
			_portraits = new Texture2D(2, 2);
			if (!_portraits.LoadImage(System.IO.File.ReadAllBytes(path)))
				throw new InvalidOperationException("Cannot decode companion portraits");
		}
		var rect = new Rect(pet.X, _portraits.height - pet.Y - pet.Height, pet.Width, pet.Height);
		sprite = Sprite.Create(_portraits, rect, new Vector2(.5f, 0), pet.Width / 1.15f);
		_sprites.Add(pet.Id, sprite);
		return sprite;
	}

	private void OnDestroy()
	{
		CloseCourt();
		if (_roundedFrame != null) Destroy(_roundedFrame);
		if (_roundedTexture != null) Destroy(_roundedTexture);
		foreach (var sprite in _sprites.Values) Destroy(sprite);
		if (_portraits != null) Destroy(_portraits);
	}

	private GameObject SpawnPet(string petId, Vector3 spawnPos, Vector3 lookAtTarget, string instanceName, out Animator animator, out string idleState, out string attackState)
	{
		var companion = ArenaCompanion.All.FirstOrDefault(pet => pet.Id == petId);
		if (companion != null)
		{
			var body = new GameObject(instanceName);
			body.transform.position = spawnPos;
			body.transform.rotation = Quaternion.LookRotation(lookAtTarget - spawnPos);
			var art = new GameObject("Portrait");
			art.transform.SetParent(body.transform, false);
			var renderer = art.AddComponent<SpriteRenderer>();
			renderer.sprite = Portrait(companion);
			var camera = _courtCamera ?? Camera.main;
			if (camera != null)
			{
				art.transform.rotation = camera.transform.rotation;
				bool targetOnRight = camera.WorldToViewportPoint(lookAtTarget).x > camera.WorldToViewportPoint(spawnPos).x;
				bool facesRight = petId != "WaterDragon" && petId != "ForestStag";
				renderer.flipX = facesRight != targetOnRight;
			}
			if (_courtCamera != null)
			{
				art.layer = CourtLayer;
				body.transform.localScale = Vector3.one * 1.34f;
				renderer.sortingOrder = 4;
				if (petId == "FireFox") renderer.sprite = _foxFrames[0];
				AddContactShadow(body);
			}
			animator = null;
			idleState = attackState = string.Empty;
			return body;
		}
		GameObject petPrefab = GetPetPrefab(petId);
		float petScale = GetPetScale(petId);
		GameObject gameObject = ((petPrefab != null) ? UnityEngine.Object.Instantiate(petPrefab, spawnPos, Quaternion.identity) : GameObject.CreatePrimitive(PrimitiveType.Capsule));
		gameObject.name = instanceName;
		gameObject.transform.position = spawnPos;
		gameObject.transform.localScale = Vector3.one * petScale;
		Vector3 vector = lookAtTarget - spawnPos;
		vector.y = 0f;
		if (vector.sqrMagnitude > 0.0001f)
		{
			gameObject.transform.rotation = Quaternion.LookRotation(vector.normalized, Vector3.up);
		}
		animator = gameObject.GetComponentInChildren<Animator>();
		ResolveAnimationStates(animator, petId, out idleState, out attackState);
		if (animator != null)
		{
			animator.applyRootMotion = false;
			animator.cullingMode = AnimatorCullingMode.AlwaysAnimate;
			if (!string.IsNullOrEmpty(idleState))
			{
				animator.Play(idleState, 0, 0f);
			}
		}
		UnityEngine.Debug.Log($"[PetBattle] Spawned {instanceName} ({petId}) at {spawnPos}, idle='{idleState}', attack='{attackState}'");
		return gameObject;
	}

	private GameObject GetPetPrefab(string petId)
	{
		if (string.Equals(petId, "Dragon", StringComparison.OrdinalIgnoreCase))
		{
			return dragonPrefab;
		}
		if (string.Equals(petId, "Frog", StringComparison.OrdinalIgnoreCase))
		{
			return frogPrefab;
		}
		return carrotPrefab;
	}

	private static float GetPetScale(string petId)
	{
		if (string.Equals(petId, "Dragon", StringComparison.OrdinalIgnoreCase))
		{
			return 0.52f;
		}
		if (string.Equals(petId, "Frog", StringComparison.OrdinalIgnoreCase))
		{
			return 0.95f;
		}
		return 0.75f;
	}

	private static void ResolveAnimationStates(Animator animator, string petId, out string idleState, out string attackState)
	{
		bool num = string.Equals(petId, "Frog", StringComparison.OrdinalIgnoreCase);
		string text = (num ? "stand" : "Idle");
		string text2 = (num ? "attack01" : "attack");
		idleState = text;
		attackState = text2;
		if (!(animator == null) && !(animator.runtimeAnimatorController == null))
		{
			string[] clipNames = animator.runtimeAnimatorController.animationClips.Select((AnimationClip c) => c.name).Distinct().ToArray();
			idleState = FindBestStateName(clipNames, text) ?? text;
			attackState = FindBestStateName(clipNames, text2) ?? text2;
		}
	}

	private static string FindBestStateName(string[] clipNames, string target)
	{
		string text = clipNames.FirstOrDefault((string n) => string.Equals(n, target, StringComparison.OrdinalIgnoreCase));
		if (text != null)
		{
			return text;
		}
		string text2 = clipNames.FirstOrDefault((string n) => n.EndsWith("|" + target, StringComparison.OrdinalIgnoreCase));
		if (text2 != null)
		{
			return text2;
		}
		return clipNames.FirstOrDefault((string n) => n.IndexOf(target, StringComparison.OrdinalIgnoreCase) >= 0);
	}

	private void ShowQuestion(int index)
	{
		if (_match == null || _match.questions == null || index >= _match.questions.Length)
		{
			EndMatch(aborted: false);
			return;
		}
		_questionIndex = index;
		_quizPanel.SetActive(true);
		StopQuestionAudio();
		_questionTimer = _match.isPractice && (_match.questionSeconds is 30 or 60 or 90)
			? _match.questionSeconds : _bridgePort > 0 ? 60 : questionTimeLimit;
		_questionDeadline = Time.realtimeSinceStartupAsDouble + _questionTimer;
		_isResolvingTurn = false;
		_feedbackText.text = string.Empty;
		_nextButton.gameObject.SetActive(false);
		_shortcuts.gameObject.SetActive(true);
		QuestionPayload questionPayload = _match.questions[index];
		string title = string.IsNullOrWhiteSpace(_match.lessonTitle) ? _match.level : _match.lessonTitle;
		_questionHeaderText.text = _practice == null ? $"{title} · Câu {index + 1}/{_match.questions.Length}"
			: $"{title} · {(_practice.IsRetry ? "Luyện lại" : "Lượt đầu")} {_practice.Number}/{_practice.Count}";
		_instructionText.text = questionPayload.questionText;
		_questionPromptText.text = questionPayload.prompt;
		_hintText.text = questionPayload.hasAudio ? "" : questionPayload.explanation;
		_replayButton.gameObject.SetActive(questionPayload.hasAudio);
		var promptRect = _questionPromptText.rectTransform;
		promptRect.offsetMax = new Vector2(questionPayload.hasAudio ? -217 : -20, promptRect.offsetMax.y);
		_waitingForAudio = questionPayload.hasAudio;
		_timerText.color = Color.white;
		_timerText.text = _waitingForAudio ? "Nghe trước" : Untimed ? "Tự luyện" : $"{Mathf.CeilToInt(_questionTimer)} giây";
		for (int i = 0; i < 4; i++)
		{
			string arg = ((questionPayload.options != null && i < questionPayload.options.Length) ? questionPayload.options[i] : string.Empty);
			_optionTexts[i].text = $"{i + 1}. {arg}";
			_optionButtons[i].interactable = !_waitingForAudio;
			_optionButtons[i].GetComponent<UnityEngine.UI.Image>().color = new Color(0.16f, 0.22f, 0.34f, 0.96f);
		}
		if (_waitingForAudio) PlayQuestionAudio();
	}

	private void OnOptionClicked(int optionIndex)
	{
		if (_isResolvingTurn || _matchEnded || _match == null || _waitingForAudio || (uint)optionIndex >= 4)
		{
			return;
		}
		if (!Untimed && !(GetQuestionSecondsLeft() > 0.0))
		{
			StartLockedTurn(answeredCorrectly: false, timedOut: true);
			return;
		}
		QuestionPayload questionPayload = _match.questions[_questionIndex];
		bool flag = optionIndex == questionPayload.correctIndex;
		if (!flag)
		{
			_optionTexts[optionIndex].text += "   × Bạn đã chọn";
			_optionButtons[optionIndex].GetComponent<UnityEngine.UI.Image>().color = new Color(0.78f, 0.2f, 0.2f, 1f);
		}
		StartLockedTurn(flag, timedOut: false);
	}

	private IEnumerator ResolveTurnRoutine(bool answeredCorrectly, bool timedOut)
	{
		_isResolvingTurn = true;
		MatchPayload match = _match;
		var question = match.questions[_questionIndex];
		int correct = question.correctIndex;
		if ((uint)correct < (uint)_optionTexts.Length)
		{
			_optionTexts[correct].text += "   ✓ Đáp án đúng";
			_optionButtons[correct].GetComponent<UnityEngine.UI.Image>().color = new Color(0.1f, 0.62f, 0.36f, 1f);
		}
		_practice?.Record(answeredCorrectly);
		if (_practice?.IsRetry != true) _totalAnswered++;
		UnityEngine.UI.Button[] optionButtons = _optionButtons;
		for (int i = 0; i < optionButtons.Length; i++)
		{
			optionButtons[i].interactable = false;
		}
		if (answeredCorrectly)
		{
			if (_practice?.IsRetry != true) _correctCount++;
			int num = Mathf.RoundToInt(_botDamagePerCorrect);
			_feedbackText.text = $"Đúng · {PetReaction(_match.playerPet, true)} · Bot mất {num} HP";
			_feedbackText.color = new Color(0.08f, 0.34f, 0.20f);
		}
		else
		{
			int num2 = Mathf.RoundToInt(playerDamagePerMistake);
			string outcome = timedOut ? "Hết giờ" : "Chưa đúng";
			_feedbackText.text = $"{outcome} · {PetReaction(_match.playerPet, false)} · Bạn mất {num2} HP";
			if (question.options != null && (uint)question.correctIndex < (uint)question.options.Length)
				_hintText.text = $"Đáp án đúng: {question.options[question.correctIndex]}";
			_feedbackText.color = new Color(0.65f, 0.15f, 0.13f);
		}
		yield return new WaitForSecondsRealtime(1.5f);
		if (_matchEnded || _match != match) yield break;
		_quizPanel.SetActive(false);
		if (_courtCamera != null && !match.reduceEffects)
			yield return CourtStrike(answeredCorrectly, match);
		if (_matchEnded || _match != match) yield break;
		if (answeredCorrectly)
		{
			if (_courtCamera == null)
			{
			PlayAttackAndHitVfx(_playerAnimator, _playerAttackState, _playerIdleState, BotSpawnPos);
			React(_match.playerPet, _playerInstance, true);
			}
			_botHp = Mathf.Max(0f, _botHp - _botDamagePerCorrect);
			if (_questionIndex + 1 >= _match.questions.Length && _correctCount >= _match.questions.Length)
				_botHp = 0f;
		}
		else
		{
			if (_courtCamera == null)
			{
			PlayAttackAndHitVfx(_botAnimator, _botAttackState, _botIdleState, PlayerSpawnPos);
			React(_match.playerPet, _playerInstance, false);
			React(_match.botPet, _botInstance, true);
			}
			_playerHp = Mathf.Max(0f, _playerHp - playerDamagePerMistake);
		}
		UpdateHpUi();
		yield return new WaitForSeconds(1.15f);
		if (_matchEnded || _match != match) yield break;
		if (_practice != null)
		{
			_quizPanel.SetActive(true);
			if (_match.questions[_questionIndex].hasAudio && !string.IsNullOrWhiteSpace(_match.questions[_questionIndex].explanation))
				_hintText.text = _match.questions[_questionIndex].explanation;
			ShowPracticeAction("Tiếp tục");
			yield break;
		}
		if (_botHp <= 0.01f || _playerHp <= 0.01f || _questionIndex + 1 >= _match.questions.Length)
		{
			EndMatch(aborted: false);
		}
		else
		{
			ShowQuestion(_questionIndex + 1);
		}
	}

	private void PlayAttackAndHitVfx(Animator attackerAnimator, string attackState, string idleState, Vector3 targetPos)
	{
		if (_match.reduceEffects) return;
		if (attackerAnimator != null && !string.IsNullOrEmpty(attackState))
		{
			attackerAnimator.CrossFadeInFixedTime(attackState, 0.08f, 0);
			StartCoroutine(ReturnToIdleAfterDelay(attackerAnimator, idleState, 0.95f));
		}
		if (fxGreenHitPrefab != null)
		{
			UnityEngine.Object.Destroy(UnityEngine.Object.Instantiate(fxGreenHitPrefab, targetPos + Vector3.up * 0.45f, Quaternion.identity), 2f);
		}
	}

	private static IEnumerator ReturnToIdleAfterDelay(Animator animator, string idleState, float delay)
	{
		yield return new WaitForSeconds(delay);
		if (animator != null && !string.IsNullOrEmpty(idleState))
		{
			animator.CrossFadeInFixedTime(idleState, 0.15f, 0);
		}
	}

	private void UpdateHpUi()
	{
		float x = Mathf.Clamp01(_botHp / maxHp);
		_botHpFill.rectTransform.anchorMax = new Vector2(x, 1f);
		_botHpText.text = $"{Mathf.CeilToInt(_botHp)} / {Mathf.RoundToInt(maxHp)}";
		float x2 = Mathf.Clamp01(_playerHp / maxHp);
		_playerHpFill.rectTransform.anchorMax = new Vector2(x2, 1f);
		_playerHpText.text = $"{Mathf.CeilToInt(_playerHp)} / {Mathf.RoundToInt(maxHp)}";
	}

	private void OnExitClicked()
	{
		if (!_matchEnded)
		{
			EndMatch(aborted: true);
		}
	}

	private void EndMatch(bool aborted)
	{
		if (_matchEnded)
		{
			return;
		}
		_matchEnded = true;
		_quizPanel.SetActive(false);
		_isResolvingTurn = true;
		StopQuestionAudio();
		bool flag = _botHp <= 0.01f;
		bool flag2 = _playerHp <= 0.01f;
		bool flag3 = _botHp > maxHp * 0.5f + 0.01f;
		bool practice = _match?.isPractice == true;
		bool scoreEligible = !practice && !aborted && !(flag2 && flag3);
		bool playerWon = !aborted && (flag || (!flag2 && _playerHp >= _botHp));
		if (!aborted && _resultOverlay != null && _practice == null)
		{
			_resultOverlay.SetActive(value: true);
			string outcome = flag ? "CHIẾN THẮNG" : flag2 ? "THẤT BẠI" : "HOÀN THÀNH";
			string score = practice ? "Luyện tập · Không cộng điểm"
				: scoreEligible ? "Được tính điểm" : "Bot còn trên 50% máu · Không tính điểm";
			_resultBannerText.text = $"{outcome}\nĐúng {_correctCount}/{_totalAnswered} câu\n{score}";
		}
		StartCoroutine(SendResultAndQuitRoutine(aborted, playerWon, scoreEligible));
	}

	private IEnumerator SendResultAndQuitRoutine(bool aborted, bool playerWon, bool scoreEligible)
	{
		if (!aborted && _practice == null)
		{
			yield return new WaitForSeconds(2f);
		}
		if (_bridgePort > 0)
		{
			MatchResultPayload obj = new MatchResultPayload
			{
				completed = !aborted,
				aborted = aborted,
				scoreEligible = scoreEligible,
				correctCount = _correctCount,
				totalAnswered = _totalAnswered,
				durationSeconds = Mathf.Max(1, Mathf.RoundToInt(_matchElapsed)),
				playerWon = playerWon
			};
			byte[] bytes = Encoding.UTF8.GetBytes(JsonUtility.ToJson(obj));
			using UnityWebRequest req = new UnityWebRequest($"http://127.0.0.1:{_bridgePort}/result", "POST");
			req.uploadHandler = new UploadHandlerRaw(bytes);
			req.downloadHandler = new DownloadHandlerBuffer();
			req.SetRequestHeader("Content-Type", "application/json");
			yield return req.SendWebRequest();
		}
		if (_standbyMode)
		{
			CloseCourt();
			_match = null;
			if (_playerInstance != null)
			{
				UnityEngine.Object.Destroy(_playerInstance);
			}
			if (_botInstance != null)
			{
				UnityEngine.Object.Destroy(_botInstance);
			}
			if (_resultOverlay != null)
			{
				_resultOverlay.SetActive(value: false);
			}
			if (_hudCanvas != null)
			{
				_hudCanvas.gameObject.SetActive(value: false);
			}
			StartCoroutine(InitializeMatchRoutine());
		}
		else
		{
			Application.Quit();
		}
	}

	private static GameObject CreatePanel(Transform parent, string name, Vector2 anchorMin, Vector2 anchorMax, Vector2 pivot, Vector2 anchoredPos, Vector2 sizeDelta, Color bgColor)
	{
		GameObject obj = new GameObject(name);
		obj.transform.SetParent(parent, worldPositionStays: false);
		RectTransform rectTransform = obj.AddComponent<RectTransform>();
		rectTransform.anchorMin = anchorMin;
		rectTransform.anchorMax = anchorMax;
		rectTransform.pivot = pivot;
		rectTransform.anchoredPosition = anchoredPos;
		rectTransform.sizeDelta = sizeDelta;
		obj.AddComponent<UnityEngine.UI.Image>().color = bgColor;
		return obj;
	}

	private static Text CreateText(Transform parent, string name, string content, Font font, int fontSize, FontStyle style, Vector2 anchorMin, Vector2 anchorMax, Vector2 pivot, Vector2 anchoredPos, Vector2 sizeDelta, Color color, TextAnchor alignment)
	{
		GameObject obj = new GameObject(name);
		obj.transform.SetParent(parent, worldPositionStays: false);
		RectTransform rectTransform = obj.AddComponent<RectTransform>();
		rectTransform.anchorMin = anchorMin;
		rectTransform.anchorMax = anchorMax;
		rectTransform.pivot = pivot;
		rectTransform.anchoredPosition = anchoredPos;
		rectTransform.sizeDelta = sizeDelta;
		Text text = obj.AddComponent<Text>();
		text.font = font;
		text.text = content;
		text.fontSize = fontSize;
		text.fontStyle = style;
		text.color = color;
		text.alignment = alignment;
		text.horizontalOverflow = HorizontalWrapMode.Wrap;
		text.verticalOverflow = VerticalWrapMode.Truncate;
		return text;
	}

	private static UnityEngine.UI.Button CreateButton(Transform parent, string name, string label, Font font, Vector2 anchorMin, Vector2 anchorMax, Vector2 pivot, Vector2 anchoredPos, Vector2 sizeDelta, Color bgColor)
	{
		GameObject obj = CreatePanel(parent, name, anchorMin, anchorMax, pivot, anchoredPos, sizeDelta, bgColor);
		UnityEngine.UI.Button result = obj.AddComponent<UnityEngine.UI.Button>();
		CreateText(obj.transform, "Label", label, font, 20, FontStyle.Bold, Vector2.zero, Vector2.one, new Vector2(0.5f, 0.5f), Vector2.zero, Vector2.zero, Color.white, TextAnchor.MiddleCenter);
		return result;
	}

	private static void CreateHpPanel(Transform parent, string name, Font font, Vector2 anchorMin, Vector2 anchorMax, Vector2 pivot, Vector2 anchoredPos, Color fillColor, out Text nameText, out Text hpText, out UnityEngine.UI.Image fillImage)
	{
		GameObject gameObject = CreatePanel(parent, name, anchorMin, anchorMax, pivot, anchoredPos, new Vector2(380f, 96f), new Color(0.06f, 0.09f, 0.16f, 0.88f));
		nameText = CreateText(gameObject.transform, "Name", "Pet", font, 22, FontStyle.Bold, new Vector2(0f, 1f), new Vector2(0.68f, 1f), new Vector2(0f, 1f), new Vector2(18f, -12f), new Vector2(0f, 32f), Color.white, TextAnchor.MiddleLeft);
		hpText = CreateText(gameObject.transform, "HpValue", "100 / 100", font, 20, FontStyle.Bold, new Vector2(0.65f, 1f), new Vector2(1f, 1f), new Vector2(1f, 1f), new Vector2(-18f, -12f), new Vector2(0f, 32f), Color.white, TextAnchor.MiddleRight);
		GameObject gameObject2 = CreatePanel(gameObject.transform, "BarBg", new Vector2(0f, 0f), new Vector2(1f, 0f), new Vector2(0.5f, 0f), new Vector2(0f, 18f), new Vector2(-36f, 24f), new Color(0.18f, 0.23f, 0.32f, 1f));
		GameObject gameObject3 = new GameObject("Fill");
		gameObject3.transform.SetParent(gameObject2.transform, worldPositionStays: false);
		RectTransform rectTransform = gameObject3.AddComponent<RectTransform>();
		rectTransform.anchorMin = Vector2.zero;
		rectTransform.anchorMax = Vector2.one;
		rectTransform.offsetMin = Vector2.zero;
		rectTransform.offsetMax = Vector2.zero;
		fillImage = gameObject3.AddComponent<UnityEngine.UI.Image>();
		fillImage.color = fillColor;
		fillImage.type = UnityEngine.UI.Image.Type.Simple;
	}

	private double GetQuestionSecondsLeft()
	{
		return _questionDeadline - Time.realtimeSinceStartupAsDouble;
	}

	private void StartLockedTurn(bool answeredCorrectly, bool timedOut)
	{
		if (!_isResolvingTurn && !_matchEnded && _match != null)
		{
			_isResolvingTurn = true;
			StopQuestionAudio();
			StartCoroutine(ResolveTurnRoutine(answeredCorrectly, timedOut));
		}
	}
}

