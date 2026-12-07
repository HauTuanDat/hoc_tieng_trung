using System.Security.Cryptography;
using Mono.Cecil;
using Mono.Cecil.Cil;
using Mono.Cecil.Rocks;
using static Mono.Cecil.Cil.OpCodes;

// The Unity project was not shipped with the WPF repository. Apply this patch only to
// the managed player included by commit aad8707, keeping its serialized scene and prefabs.
const string originalSha256 = "C453E584B5496C20FBAAC8A1767308D3A302336D108BDB27FD3B5EFF77E84CE9";
if (args.Length != 2)
{
    Console.Error.WriteLine("Usage: PetBattlePatch <original Assembly-CSharp.dll> <patched output.dll>");
    return 2;
}

string input = Path.GetFullPath(args[0]);
string output = Path.GetFullPath(args[1]);
if (string.Equals(input, output, StringComparison.OrdinalIgnoreCase) || File.Exists(output)
    || !string.Equals(Convert.ToHexString(SHA256.HashData(File.ReadAllBytes(input))), originalSha256, StringComparison.Ordinal))
{
    Console.Error.WriteLine("Use the original managed player from aad8707 and a new output path.");
    return 2;
}

using var target = ModuleDefinition.ReadModule(input);
using var core = ModuleDefinition.ReadModule(Path.Combine(Path.GetDirectoryName(input)!, "UnityEngine.CoreModule.dll"));
var arena = target.GetType("PetBattle.PetBattleArenaController");
MethodDefinition Method(string name) => arena.Methods.Single(method => method.Name == name);
FieldDefinition Field(string name) => arena.Fields.Single(field => field.Name == name);
var now = target.ImportReference(core.GetType("UnityEngine.Time").Methods.Single(method =>
    method.Name == "get_realtimeSinceStartupAsDouble"));
var timer = Field("_questionTimer");
var resolving = Field("_isResolvingTurn");
var ended = Field("_matchEnded");
var match = Field("_match");
var deadline = new FieldDefinition("_questionDeadline", FieldAttributes.Private, target.TypeSystem.Double);
arena.Fields.Add(deadline);

var secondsLeft = new MethodDefinition("GetQuestionSecondsLeft", MethodAttributes.Private, target.TypeSystem.Double);
arena.Methods.Add(secondsLeft);
var seconds = secondsLeft.Body.GetILProcessor();
seconds.Emit(Ldarg_0);
seconds.Emit(Ldfld, deadline);
seconds.Emit(Call, now);
seconds.Emit(Sub);
seconds.Emit(Ret);

var update = Method("Update");
var click = Method("OnOptionClicked");
var show = Method("ShowQuestion");
var coroutine = Method("ResolveTurnRoutine");
var startCoroutine = (MethodReference)update.Body.Instructions
    .Single(instruction => Calls(instruction, coroutine.Name)).Next.Operand;
var start = new MethodDefinition("StartLockedTurn", MethodAttributes.Private, target.TypeSystem.Void);
start.Parameters.Add(new ParameterDefinition("answeredCorrectly", ParameterAttributes.None, target.TypeSystem.Boolean));
start.Parameters.Add(new ParameterDefinition("timedOut", ParameterAttributes.None, target.TypeSystem.Boolean));
arena.Methods.Add(start);

// Both Unity callbacks execute on the main thread. Claim the turn before starting any
// coroutine, so a second callback cannot apply damage or advance the question.
var gate = start.Body.GetILProcessor();
var done = gate.Create(Ret);
gate.Emit(Ldarg_0);
gate.Emit(Ldfld, resolving);
gate.Emit(Brtrue, done);
gate.Emit(Ldarg_0);
gate.Emit(Ldfld, ended);
gate.Emit(Brtrue, done);
gate.Emit(Ldarg_0);
gate.Emit(Ldfld, match);
gate.Emit(Brfalse, done);
gate.Emit(Ldarg_0);
gate.Emit(Ldc_I4_1);
gate.Emit(Stfld, resolving);
gate.Emit(Ldarg_0);
gate.Emit(Ldarg_0);
gate.Emit(Ldarg_1);
gate.Emit(Ldarg_2);
gate.Emit(Call, coroutine);
gate.Emit(Call, startCoroutine);
gate.Emit(Pop);
gate.Append(done);

var turnRoutine = arena.NestedTypes.Single(type => type.Name.StartsWith("<ResolveTurnRoutine>", StringComparison.Ordinal));
var advance = turnRoutine.Methods.Single(method => method.Name == "MoveNext");
foreach (var method in new[] { update, click, show, advance })
    method.Body.SimplifyMacros();

// Use the same real-time deadline for the countdown and the input callback. A click
// at the deadline counts as a timeout even when the timer's Update has not run yet.
var setTimer = show.Body.Instructions.Single(instruction => IsField(instruction, Stfld, timer));
var showIl = show.Body.GetILProcessor();
InsertBefore(showIl, setTimer.Next,
    showIl.Create(Ldarg_0), showIl.Create(Call, now), showIl.Create(Ldarg_0),
    showIl.Create(Ldfld, timer), showIl.Create(Conv_R8), showIl.Create(Add), showIl.Create(Stfld, deadline));

var tick = update.Body.Instructions.Single(instruction =>
    IsField(instruction, Ldfld, timer) && Calls(instruction.Next, "get_deltaTime"));
var oldSubtraction = tick.Next.Next;
Replace(tick.Next, Conv_R4);
Replace(oldSubtraction, Nop);
Replace(tick, Call, secondsLeft);

var activeMatch = click.Body.Instructions.Single(instruction =>
    IsField(instruction, Ldfld, match) && instruction.Next.OpCode == Brtrue).Next;
var onTime = (Instruction)activeMatch.Operand;
var clickIl = click.Body.GetILProcessor();
var checkDeadline = clickIl.Create(Ldarg_0);
activeMatch.Operand = checkDeadline;
InsertBefore(clickIl, onTime, checkDeadline, clickIl.Create(Call, secondsLeft),
    clickIl.Create(Ldc_R8, 0.0), clickIl.Create(Bgt, onTime), clickIl.Create(Ldarg_0),
    clickIl.Create(Ldc_I4_0), clickIl.Create(Ldc_I4_1), clickIl.Create(Call, start), clickIl.Create(Ret));

foreach (var callback in new[] { update, click })
{
    var resolveCall = callback.Body.Instructions.Single(instruction => Calls(instruction, coroutine.Name));
    Replace(resolveCall.Previous.Previous.Previous.Previous, Nop);
    Replace(resolveCall.Next.Next, Nop);
    Replace(resolveCall.Next, Nop);
    Replace(resolveCall, Call, start);
}

// The animation may finish after the player exits. The coroutine may advance only
// the match that was active when it began waiting.
var originalMatch = new FieldDefinition("_resolvingMatch", FieldAttributes.Private, match.FieldType);
turnRoutine.Fields.Add(originalMatch);
var controller = advance.Body.Variables.Single(variable => variable.VariableType.FullName == arena.FullName);
var advanceIl = advance.Body.GetILProcessor();
var wait = advance.Body.Instructions.Single(instruction =>
    instruction.OpCode == Newobj && instruction.Operand is MethodReference constructor
                                && constructor.DeclaringType.FullName == "UnityEngine.WaitForSeconds");
var waitStart = wait.Previous.Previous;
InsertBefore(advanceIl, waitStart, advanceIl.Create(Ldarg_0), advanceIl.Create(Ldloc, controller),
    advanceIl.Create(Ldfld, match), advanceIl.Create(Stfld, originalMatch));

var resume = advance.Body.Instructions.SkipWhile(instruction => instruction != wait).First(instruction =>
    instruction.OpCode == Stfld && instruction.Operand is FieldReference field && field.Name == "<>1__state"
                                && instruction.Previous.OpCode == Ldc_I4 && instruction.Previous.Operand is -1).Next;
var finish = advance.Body.Instructions[^2];
InsertBefore(advanceIl, resume, advanceIl.Create(Ldloc, controller), advanceIl.Create(Ldfld, ended),
    advanceIl.Create(Brtrue, finish), advanceIl.Create(Ldloc, controller), advanceIl.Create(Ldfld, match),
    advanceIl.Create(Ldarg_0), advanceIl.Create(Ldfld, originalMatch), advanceIl.Create(Bne_Un, finish));

foreach (var method in new[] { update, click, show, advance, start, secondsLeft })
    method.Body.OptimizeMacros();

target.Write(output);
Console.WriteLine(output);
return 0;

static bool Calls(Instruction instruction, string name) =>
    instruction.OpCode == Call && instruction.Operand is MethodReference method && method.Name == name;

static bool IsField(Instruction instruction, OpCode opcode, FieldDefinition target) =>
    instruction.OpCode == opcode && instruction.Operand is FieldReference field && field.FullName == target.FullName;

static void InsertBefore(ILProcessor il, Instruction target, params Instruction[] instructions)
{
    foreach (var instruction in instructions)
        il.InsertBefore(target, instruction);
}

static void Replace(Instruction instruction, OpCode opcode, object? operand = null)
{
    instruction.OpCode = opcode;
    instruction.Operand = operand;
}
