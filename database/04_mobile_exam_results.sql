-- Run against QuizDb. No identity, username or account secret is stored in the payload.
IF OBJECT_ID('dbo.MobileExamResults','U') IS NULL
BEGIN
    CREATE TABLE dbo.MobileExamResults (
        UserId int NOT NULL REFERENCES dbo.Users(Id) ON DELETE CASCADE,
        Bank varchar(32) NOT NULL,
        Started bigint NOT NULL,
        Payload nvarchar(max) NOT NULL,
        CONSTRAINT PK_MobileExamResults PRIMARY KEY (UserId, Bank, Started),
        CONSTRAINT CK_MobileExamResults_size CHECK (DATALENGTH(Payload) <= 65536)
    );
END;
