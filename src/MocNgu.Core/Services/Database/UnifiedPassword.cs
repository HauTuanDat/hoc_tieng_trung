using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Identity;

namespace QuizApp.Services;

internal static class UnifiedPassword
{
    private static readonly PasswordHasher<string> LegacyWebHasher = new();

    public static string Hash(string password)
    {
        byte[] salt = RandomNumberGenerator.GetBytes(16);
        byte[] hash = Derive(password, salt);
        return $"pbkdf2-sha256-600000:{Convert.ToBase64String(salt)}:{Convert.ToBase64String(hash)}";
    }

    public static bool Verify(string username, string password, string stored, out bool shouldUpgrade)
    {
        shouldUpgrade = false;
        if (string.IsNullOrEmpty(stored) || string.IsNullOrEmpty(password)) return false;

        try
        {
            var parts = stored.Split(':');
            if (parts.Length == 3 && parts[0] == "pbkdf2-sha256-600000")
            {
                return CryptographicOperations.FixedTimeEquals(
                    Derive(password, Convert.FromBase64String(parts[1])),
                    Convert.FromBase64String(parts[2]));
            }

            if (stored.Length == 64)
            {
                bool ok = CryptographicOperations.FixedTimeEquals(
                    SHA256.HashData(Encoding.UTF8.GetBytes(password)),
                    Convert.FromHexString(stored));
                shouldUpgrade = ok;
                return ok;
            }

            var webResult = LegacyWebHasher.VerifyHashedPassword(username, stored, password);
            if (webResult != PasswordVerificationResult.Failed)
            {
                shouldUpgrade = true;
                return true;
            }
        }
        catch
        {
            return false;
        }
        return false;
    }

    private static byte[] Derive(string password, byte[] salt) =>
        Rfc2898DeriveBytes.Pbkdf2(password, salt, 600000, HashAlgorithmName.SHA256, 32);
}
