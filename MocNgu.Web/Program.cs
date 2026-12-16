using Microsoft.AspNetCore.DataProtection;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Identity;
using MocNgu.Web;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddCors(options =>
    options.AddPolicy("MobileCors", policy =>
        policy.AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod()));
builder.Services.AddControllersWithViews(options =>
    options.Filters.Add(new Microsoft.AspNetCore.Mvc.AutoValidateAntiforgeryTokenAttribute()));
builder.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme).AddCookie(options =>
{
    options.LoginPath = "/account/login";
    options.Cookie.Name = "MocNgu.Web.Auth";
});
builder.Services.AddAuthorization();
builder.Services.AddRateLimiter(options =>
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddPolicy("account", context =>
        RateLimitPartition.GetFixedWindowLimiter(context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
            _ => new FixedWindowRateLimiterOptions { PermitLimit = 12, Window = TimeSpan.FromMinutes(2) }));
});
builder.Services.AddScoped<IPasswordHasher<string>, PasswordHasher<string>>();
bool useDemo = builder.Environment.IsDevelopment() && builder.Configuration.GetValue<bool>("Study:UseDemoData");
if (useDemo)
{
    builder.Services.AddSingleton<IStudyStore, DemoStudyStore>();
    builder.Services.AddDataProtection().UseEphemeralDataProtectionProvider();
}
else
    builder.Services.AddScoped<IStudyStore, StudyStore>();

var app = builder.Build();
app.Lifetime.ApplicationStarted.Register(() =>
{
    QuizApp.Services.LocalPronunciationService.Instance.StartWarmUp();
    QuizApp.Services.FunAsrTranscriptionService.Instance.StartWarmUp();
    QuizApp.Services.ChatService.StartWarmUp();
});
app.Lifetime.ApplicationStopping.Register(() => QuizApp.Services.LocalPronunciationService.Instance.StopWorker(shuttingDown: true));
if (useDemo) app.Logger.LogInformation("Using in-memory HSK 1 demo data.");
app.UseExceptionHandler(errorApp =>
{
    errorApp.Run(async context =>
    {
        context.Response.StatusCode = StatusCodes.Status500InternalServerError;
        if (context.Request.Path.StartsWithSegments("/api"))
        {
            context.Response.ContentType = "application/json; charset=utf-8";
            await context.Response.WriteAsJsonAsync(new
            {
                message = "Dịch vụ tạm thời gián đoạn, vui lòng thử lại sau giây lát."
            });
            return;
        }
        context.Response.Redirect("/study/error");
    });
});
if (!app.Environment.IsDevelopment())
{
    app.UseHsts();
    app.UseHttpsRedirection();
}
app.Use(async (context, next) =>
{
    var rawPath = context.Request.Path.Value ?? string.Empty;
    var badIdx = rawPath.IndexOf("](", StringComparison.Ordinal);
    if (badIdx >= 0)
    {
        var cleanPath = badIdx == 0 ? "/" : rawPath[..badIdx];
        if (cleanPath.Equals("/mobile", StringComparison.OrdinalIgnoreCase))
            cleanPath = "/mobile/";
        else if (cleanPath.Equals("/desktop", StringComparison.OrdinalIgnoreCase))
            cleanPath = "/desktop/";
        context.Response.Redirect(string.IsNullOrWhiteSpace(cleanPath) ? "/" : cleanPath);
        return;
    }
    await next();
});
app.UseDefaultFiles();
app.UseStaticFiles();
app.MapStaticAssets();
app.MapGet("/mobile", () => Results.Redirect("/mobile/"));
app.MapGet("/mobile/{**rest}", () => Results.Redirect("/mobile/"));
app.MapGet("/desktop", () => Results.Redirect("/desktop/"));
app.MapGet("/desktop/{**rest}", () => Results.Redirect("/desktop/"));
app.MapGet("/images/da-large.png", () =>
{
    var image = typeof(Program).Assembly.GetManifestResourceStream("MocNgu.Vocabulary.DaLarge");
    return image is null ? Results.NotFound() : Results.Stream(image, "image/png");
});
app.UseRouting();
app.UseCors("MobileCors");
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();
app.MapMobileApi(useDemo);
app.MapControllerRoute("default", "{controller=Study}/{action=Index}/{id?}");
app.Run();