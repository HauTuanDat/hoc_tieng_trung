-- Run in the existing QuizDb database after the desktop schema has been created.
IF OBJECT_ID(N'dbo.ChineseVocabularies', N'U') IS NULL
    THROW 50001, 'Run the existing QuizDb schema first.', 1;

IF OBJECT_ID(N'dbo.WebAccounts', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.WebAccounts (
        Id int IDENTITY PRIMARY KEY,
        Username nvarchar(100) NOT NULL,
        NormalizedUsername nvarchar(100) NOT NULL UNIQUE,
        PasswordHash nvarchar(256) NOT NULL
    );
END;

IF OBJECT_ID(N'dbo.WebVocabularyProgress', N'U') IS NULL
BEGIN
    CREATE TABLE dbo.WebVocabularyProgress (
        UserId int NOT NULL REFERENCES dbo.WebAccounts(Id),
        Level nvarchar(20) NOT NULL,
        Word nvarchar(100) NOT NULL,
        Pinyin nvarchar(200) NOT NULL,
        LearnedAt datetime2 NOT NULL DEFAULT SYSUTCDATETIME(),
        CONSTRAINT PK_WebVocabularyProgress PRIMARY KEY (UserId, Level, Word, Pinyin)
    );
END;