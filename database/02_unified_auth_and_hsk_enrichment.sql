-- ============================================================================
-- Unified Database Schema & Vocabulary Enrichment for Desktop, Web & Mobile
-- ============================================================================

IF OBJECT_ID(N'dbo.ChineseVocabularies', N'U') IS NULL
    THROW 50001, 'Run the root DatabaseSetup.sql schema in QuizDb first.', 1;

IF OBJECT_ID(N'dbo.Users', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.Users (
        Id INT IDENTITY(1,1) PRIMARY KEY,
        Username NVARCHAR(100) NOT NULL UNIQUE,
        Email NVARCHAR(200) NOT NULL UNIQUE,
        FullName NVARCHAR(200) NOT NULL,
        PasswordHash NVARCHAR(256) NOT NULL,
        AvatarUrl NVARCHAR(500) NULL,
        IsPremium BIT NOT NULL DEFAULT 1,
        WordsLearnedCount INT NOT NULL DEFAULT 0,
        ListeningCount INT NOT NULL DEFAULT 0,
        WritingCount INT NOT NULL DEFAULT 0,
        ReadingCount INT NOT NULL DEFAULT 0,
        SentenceCount INT NOT NULL DEFAULT 0,
        StreakDays INT NOT NULL DEFAULT 0,
        CurrentLevel NVARCHAR(50) NOT NULL DEFAULT N'HSK 1',
        CreatedAt DATETIME NOT NULL DEFAULT GETDATE(),
        LastLoginAt DATETIME NULL
    );
    CREATE INDEX IX_Users_Username ON dbo.Users(Username);
    CREATE INDEX IX_Users_Email ON dbo.Users(Email);
END;

IF COL_LENGTH(N'dbo.ChineseVocabularies', N'OwnerUserId') IS NULL
    ALTER TABLE dbo.ChineseVocabularies ADD OwnerUserId INT NULL REFERENCES dbo.Users(Id);

IF OBJECT_ID(N'dbo.UserWordProgress', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.UserWordProgress (
        UserId INT NOT NULL REFERENCES dbo.Users(Id),
        VocabId INT NOT NULL REFERENCES dbo.ChineseVocabularies(Id) ON DELETE CASCADE,
        IsMastered BIT NOT NULL DEFAULT 0,
        PracticeCount INT NOT NULL DEFAULT 0,
        LastPracticed DATETIME2 NULL,
        CONSTRAINT PK_UserWordProgress PRIMARY KEY (UserId, VocabId)
    );
END;

IF OBJECT_ID(N'dbo.UserStudyEvents', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.UserStudyEvents (
        Id BIGINT IDENTITY PRIMARY KEY,
        UserId INT NOT NULL REFERENCES dbo.Users(Id),
        Skill NVARCHAR(20) NOT NULL,
        Correct INT NULL,
        Total INT NULL,
        ItemKey NVARCHAR(128) NULL,
        CompletedAt DATETIME2 NOT NULL DEFAULT GETDATE()
    );
    CREATE INDEX IX_UserStudyEvents_Date ON dbo.UserStudyEvents(UserId, CompletedAt);
    CREATE UNIQUE INDEX UX_UserStudyEvents_Item ON dbo.UserStudyEvents(UserId, Skill, ItemKey) WHERE ItemKey IS NOT NULL;
END;

IF OBJECT_ID(N'dbo.SpeakingWordProgress', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.SpeakingWordProgress (
        UserId INT NOT NULL REFERENCES dbo.Users(Id),
        WordKey BINARY(32) NOT NULL,
        PracticedAt DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT PK_SpeakingWordProgress PRIMARY KEY (UserId, WordKey)
    );
END;

-- 1. Enrich HSK 3.0 rows with ExampleHanzi / ExamplePinyin / ExampleMeaning from matching HSK 1..6 rows
UPDATE target
SET target.ExampleHanzi = leg.ExampleHanzi,
    target.ExamplePinyin = leg.ExamplePinyin,
    target.ExampleMeaning = leg.ExampleMeaning
FROM dbo.ChineseVocabularies AS target
CROSS APPLY (
    SELECT TOP (1) src.ExampleHanzi, src.ExamplePinyin, src.ExampleMeaning
    FROM dbo.ChineseVocabularies AS src
    WHERE src.Level IN (N'HSK 1', N'HSK 2', N'HSK 3', N'HSK 4', N'HSK 5', N'HSK 6')
      AND src.ExampleHanzi IS NOT NULL AND LTRIM(RTRIM(src.ExampleHanzi)) <> N''
      AND src.Word = CASE
          WHEN target.Word LIKE N'%[0-9]' THEN LEFT(target.Word, LEN(target.Word) - 1)
          ELSE target.Word END
    ORDER BY CASE
        WHEN RIGHT(src.Level, 1) = RIGHT(target.Level, 1) THEN 0
        ELSE 1 END, src.Id
) AS leg
WHERE target.Level LIKE N'HSK 3.0 - %'
  AND (target.ExampleHanzi IS NULL OR LTRIM(RTRIM(target.ExampleHanzi)) = N'');

-- 2. Add curated HSK 1 Family & Food example sentences onto HSK 3.0 - 1 rows
MERGE dbo.ChineseVocabularies AS target
USING (VALUES
    (3,   N'这是我爸爸。',       N'Zhè shì wǒ bàba.',          N'Đây là bố mình.'),
    (8,   N'我想吃包子。',       N'Wǒ xiǎng chī bāozi.',       N'Mình muốn ăn bánh bao.'),
    (16,  N'这个菜很好吃。',     N'Zhè ge cài hěn hǎochī.',    N'Món này rất ngon.'),
    (17,  N'你喝茶吗？',         N'Nǐ hē chá ma?',             N'Bạn uống trà không?'),
    (21,  N'我们一起吃饭吧。',   N'Wǒmen yìqǐ chīfàn ba.',     N'Chúng mình ăn cơm cùng nhau nhé.'),
    (31,  N'他是我弟弟。',       N'Tā shì wǒ dìdi.',           N'Em ấy là em trai mình.'),
    (48,  N'这是他的儿子。',     N'Zhè shì tā de érzi.',       N'Đây là con trai anh ấy.'),
    (58,  N'他是我哥哥。',       N'Tā shì wǒ gēge.',           N'Anh ấy là anh trai mình.'),
    (68,  N'这个孩子五岁。',     N'Zhè ge háizi wǔ suì.',      N'Đứa trẻ này năm tuổi.'),
    (72,  N'这个包子很好吃。',   N'Zhè ge bāozi hěn hǎochī.',  N'Cái bánh bao này rất ngon.'),
    (77,  N'我想喝水。',         N'Wǒ xiǎng hē shuǐ.',         N'Mình muốn uống nước.'),
    (84,  N'我吃一个鸡蛋。',     N'Wǒ chī yí ge jīdàn.',       N'Mình ăn một quả trứng gà.'),
    (86,  N'我在家。',           N'Wǒ zài jiā.',               N'Mình đang ở nhà.'),
    (87,  N'这是我的家人。',     N'Zhè shì wǒ de jiārén.',     N'Đây là người nhà của mình.'),
    (90,  N'我们吃饺子吧。',     N'Wǒmen chī jiǎozi ba.',      N'Chúng mình ăn sủi cảo nhé.'),
    (92,  N'她是我姐姐。',       N'Tā shì wǒ jiějie.',         N'Chị ấy là chị gái mình.'),
    (114, N'这是我妈妈。',       N'Zhè shì wǒ māma.',          N'Đây là mẹ mình.'),
    (123, N'我有一个妹妹。',     N'Wǒ yǒu yí ge mèimei.',      N'Mình có một em gái.'),
    (125, N'你想吃米饭吗？',     N'Nǐ xiǎng chī mǐfàn ma?',    N'Bạn muốn ăn cơm không?'),
    (126, N'我买了面包。',       N'Wǒ mǎi le miànbāo.',        N'Mình đã mua bánh mì.'),
    (127, N'他在吃面条儿。',     N'Tā zài chī miàntiáor.',     N'Anh ấy đang ăn mì.'),
    (146, N'你好吗？',           N'Nǐ hǎo ma?',                N'Bạn khỏe không?'),
    (150, N'您好！',             N'Nín hǎo!',                  N'Cháu chào ạ!'),
    (151, N'我每天喝牛奶。',     N'Wǒ měitiān hē niúnǎi.',     N'Mình uống sữa bò mỗi ngày.'),
    (153, N'这是她的女儿。',     N'Zhè shì tā de nǚ’ér.',      N'Đây là con gái cô ấy.'),
    (159, N'这是一个苹果。',     N'Zhè shì yí ge píngguǒ.',    N'Đây là một quả táo.'),
    (192, N'请喝水。',           N'Qǐng hē shuǐ.',             N'Mời bạn uống nước.'),
    (193, N'我喜欢吃水果。',     N'Wǒ xǐhuan chī shuǐguǒ.',    N'Mình thích ăn trái cây.'),
    (221, N'我是学生。',         N'Wǒ shì xuésheng.',          N'Mình là học sinh.'),
    (235, N'你好，小朋友！',     N'Nǐ hǎo, xiǎopéngyǒu!',      N'Chào em!')
) AS ex(OrderNum, Hanzi, Pinyin, Vi)
ON target.Level = N'HSK 3.0 - 1' AND target.OrderNumber = ex.OrderNum
   AND (target.ExampleHanzi IS NULL OR LTRIM(RTRIM(target.ExampleHanzi)) = N'')
WHEN MATCHED THEN UPDATE SET
    target.ExampleHanzi = ex.Hanzi,
    target.ExamplePinyin = ex.Pinyin,
    target.ExampleMeaning = ex.Vi;

-- 3. Copy Vietnamese meanings from legacy HSK 1..6 onto HSK 3.0 - 1, 5, 6 where [EN] exists
UPDATE target
SET target.Meaning = leg.Meaning
FROM dbo.ChineseVocabularies AS target
CROSS APPLY (
    SELECT TOP (1) src.Meaning
    FROM dbo.ChineseVocabularies AS src
    WHERE src.Level IN (N'HSK 1', N'HSK 2', N'HSK 3', N'HSK 4', N'HSK 5', N'HSK 6')
      AND src.Meaning NOT LIKE N'[[]EN]%'
      AND LTRIM(RTRIM(src.Meaning)) <> N''
      AND src.Word = CASE
          WHEN target.Word LIKE N'%[0-9]' THEN LEFT(target.Word, LEN(target.Word) - 1)
          ELSE target.Word END
    ORDER BY CASE
        WHEN RIGHT(src.Level, 1) = RIGHT(target.Level, 1) THEN 0
        ELSE 1 END, src.Id
) AS leg
WHERE target.Level IN (N'HSK 3.0 - 1', N'HSK 3.0 - 5', N'HSK 3.0 - 6')
  AND target.Meaning LIKE N'[[]EN]%';

-- 4. Sync UserWordProgress across duplicate sibling words (HSK X <-> HSK 3.0 - X)
INSERT INTO dbo.UserWordProgress (UserId, VocabId, IsMastered, PracticeCount, LastPracticed)
SELECT DISTINCT p.UserId, sibling.Id, p.IsMastered, p.PracticeCount, p.LastPracticed
FROM dbo.UserWordProgress AS p
JOIN dbo.ChineseVocabularies AS learnedWord ON learnedWord.Id = p.VocabId
JOIN dbo.ChineseVocabularies AS sibling
  ON RIGHT(sibling.Level, 1) = RIGHT(learnedWord.Level, 1)
 AND sibling.Level LIKE N'HSK%'
 AND learnedWord.Level LIKE N'HSK%'
 AND sibling.Id <> learnedWord.Id
 AND (CASE WHEN sibling.Word LIKE N'%[0-9]' THEN LEFT(sibling.Word, LEN(sibling.Word) - 1) ELSE sibling.Word END)
   = (CASE WHEN learnedWord.Word LIKE N'%[0-9]' THEN LEFT(learnedWord.Word, LEN(learnedWord.Word) - 1) ELSE learnedWord.Word END)
WHERE p.IsMastered = 1
  AND NOT EXISTS (
      SELECT 1 FROM dbo.UserWordProgress AS existing
      WHERE existing.UserId = p.UserId AND existing.VocabId = sibling.Id
  );
