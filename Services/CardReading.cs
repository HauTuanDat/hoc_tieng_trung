using System.IO;
using System.Security;
using System.Text;
using System.Text.RegularExpressions;

namespace QuizApp.Services;

// Keep the lexical reading (identity of a card) separate from the tones heard in connected speech.
internal sealed record CardReading(string Hanzi, string Numbered, string Spoken)
{
    // Mandarin syllables accepted by the Windows zh-CN phone converter, in Pinyin spelling.
    private static readonly HashSet<string> Syllables = new("""
        a ai an ang ao ba bai ban bang bao bei ben beng bi bian biao bie bin bing bo bu
        ca cai can cang cao ce cen ceng cha chai chan chang chao che chen cheng chi chong chou chu chuai chuan chuang chui chun chuo ci cong cou cu cuan cui cun cuo
        da dai dan dang dao de dei den deng di dia dian diao die ding diu dong dou du duan dui dun duo e ei en er
        fa fan fang fei fen feng fo fou fu ga gai gan gang gao ge gei gen geng gong gou gu gua guai guan guang gui gun guo
        ha hai han hang hao he hei hen heng hong hou hu hua huai huan huang hui hun huo
        ji jia jian jiang jiao jie jin jing jiong jiu ju juan jue jun ka kai kan kang kao ke kei ken keng kong kou ku kua kuai kuan kuang kui kun kuo
        la lai lan lang lao le lei leng li lia lian liang liao lie lin ling liu lo long lou lu luan lüe lun luo lü
        ma mai man mang mao me mei men meng mi mian miao mie min ming miu mo mou mu
        na nai nan nang nao ne nei nen neng ni nian niang niao nie nin ning niu nong nou nu nuan nüe nuo nü o ou
        pa pai pan pang pao pei pen peng pi pian piao pie pin ping po pou pu qi qia qian qiang qiao qie qin qing qiong qiu qu quan que qun
        ran rang rao re ren reng ri rong rou ru ruan rui run ruo
        sa sai san sang sao se sen seng sha shai shan shang shao she shei shen sheng shi shou shu shua shuai shuan shuang shui shun shuo si song sou su suan sui sun suo
        ta tai tan tang tao te tei teng ti tian tiao tie ting tong tou tu tuan tui tun tuo wa wai wan wang wei wen weng wo wu
        xi xia xian xiang xiao xie xin xing xiong xiu xu xuan xue xun ya yan yang yao ye yi yin ying yo yong you yu yuan yue yun
        za zai zan zang zao ze zei zen zeng zha zhai zhan zhang zhao zhe zhei zhen zheng zhi zhong zhou zhu zhua zhuai zhuan zhuang zhui zhun zhuo zi zong zou zu zuan zui zun zuo
        """.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries), StringComparer.Ordinal);

    private static readonly Lazy<Dictionary<(string, string), int>> NativeSamples = new(() =>
    {
        // Only word/reading pairs listed in Assets/Hsk30/ReferenceAudio/NOTICE.md.
        (int Id, string Word, string Pinyin)[] verified =
        [
            (3,"爸爸","ba4 ba5"), (131,"哪","na3"), (114,"妈妈","ma1 ma5"), (58,"哥哥","ge1 ge5"),
            (31,"弟弟","di4 di5"), (92,"姐姐","jie3 jie5"), (123,"妹妹","mei4 mei5"), (48,"儿子","er2 zi5"),
            (153,"女儿","nü3 er2"), (68,"孩子","hai2 zi5"), (86,"家","jia1"), (146,"你","ni3"),
            (221,"我","wo3"), (150,"您","nin2"), (90,"饺子","jiao3 zi5"), (84,"鸡蛋","ji1 dan4"),
            (125,"米饭","mi3 fan4"), (126,"面包","mian4 bao1"), (127,"面条儿","mian4 tiao2r"),
            (151,"牛奶","niu2 nai3"), (192,"水","shui3"), (16,"菜","cai4"), (17,"茶","cha2"),
            (159,"苹果","ping2 guo3"), (193,"水果","shui3 guo3"), (21,"吃","chi1"), (77,"喝","he1"),
            (72,"好吃","hao3 chi1"), (8,"包子","bao1 zi5")
        ];
        return verified.ToDictionary(x => (x.Word, x.Pinyin), x => x.Id);
    });

    internal string? ReferenceFile()
    {
        if (!NativeSamples.Value.TryGetValue((Hanzi, Numbered), out int id)) return null;
        string path = Path.Combine(AppContext.BaseDirectory, "Assets", "Hsk30", "ReferenceAudio", $"{id}.wav");
        return File.Exists(path) && new FileInfo(path).Length > 44 ? path : null;
    }

    internal static CardReading? Parse(string text, string? pinyin)
    {
        if (string.IsNullOrWhiteSpace(pinyin)) return null;
        string hanzi = Regex.Replace(text.Trim().Normalize(), @"(?<=[\u3400-\u9fff])[0-9]+$", "");
        string reading = pinyin.Split(['/', '／'], 2)[0].Trim().ToLowerInvariant().Normalize();
        // Legacy cards can carry a second written form in parentheses.
        if (hanzi is "哪里 (哪儿)" or "哪里（哪儿）")
        {
            hanzi = "哪里";
            reading = reading.Split(['(', '（'])[0].Trim();
        }
        if (hanzi.Length is 0 or > 100 || reading.Length > 800 || !Regex.IsMatch(hanzi, @"^[\u3400-\u9fff〇]+$"))
            return null;
        reading = reading.Replace("u:", "ü").Replace('v', 'ü');
        reading = Regex.Replace(reading, @"[\s'’‘ʼ\-]+", " ");
        var parts = new string[hanzi.Length];
        var failed = new HashSet<(int, int)>();

        // Respect explicit boundaries and the number of characters. A joined
        // vowel-initial syllable needs an apostrophe (西安 xī'ān vs 先 xiān).
        bool Split(int offset, int index)
        {
            if (offset == reading.Length) return index == parts.Length;
            if (index >= parts.Length || !failed.Add((offset, index))) return false;
            if (reading[offset] == ' ') return Split(offset + 1, index);
            for (int end = Math.Min(offset + 8, reading.Length); end > offset; end--)
            {
                string token = reading[offset..end];
                if (token.Contains(' ')) continue;
                if (end < reading.Length && "aeoāáǎàēéěèōóǒò".Contains(reading[end]) && !char.IsDigit(token[^1]))
                    continue;
                bool suffix = index + 1 < hanzi.Length && hanzi[index + 1] is '儿' or '兒' &&
                    (token.EndsWith('r') || token.Length > 1 && token[^2] == 'r' && char.IsDigit(token[^1]));
                if (suffix) token = token.Remove(token.LastIndexOf('r'), 1);
                if (token.Length == 0) continue;
                int tone = 0;
                if (token[^1] is >= '0' and <= '5')
                {
                    tone = token[^1] == '0' ? 5 : token[^1] - '0';
                    token = token[..^1];
                }
                var plain = new StringBuilder();
                foreach (char c in token.Normalize(NormalizationForm.FormD))
                {
                    int mark = "\u0304\u0301\u030c\u0300".IndexOf(c) + 1;
                    if (mark == 0) plain.Append(c);
                    else if (tone == 0) tone = mark;
                    else { tone = -1; break; }
                }
                string spelling = plain.ToString().Normalize();
                if (tone < 0 || !Syllables.Contains(spelling)) continue;
                parts[index] = spelling + (tone == 0 ? 5 : tone) + (suffix ? "r" : "");
                if (suffix) parts[index + 1] = "";
                if (Split(end, index + (suffix ? 2 : 1))) return true;
            }
            return false;
        }

        if (!Split(0, 0)) return null;
        string Join() => string.Join(" ", parts.Where(s => s.Length != 0));
        string numbered = Join();
        for (int i = 0; i + 1 < parts.Length; i++)
        {
            if (parts[i].Length == 0 || parts[i + 1].Length == 0) continue;
            char next = parts[i + 1].TrimEnd('r')[^1];
            if (parts[i].EndsWith('3') && next == '3') parts[i] = parts[i][..^1] + "2";
            if (hanzi[i] == '不' && parts[i] == "bu4" && next == '4') parts[i] = "bu2";
            if (hanzi[i] == '一' && parts[i] == "yi1" && (i == 0 || hanzi[i-1] != '第')
                && !"零〇一二三四五六七八九".Contains(hanzi[i + 1]))
                parts[i] = next == '4' || hanzi[i + 1] == '个' ? "yi2" : next is '1' or '2' or '3' ? "yi4" : "yi1";
        }
        return new(hanzi, numbered, Join());
    }

    internal string Phoneme(bool google = false)
    {
        var phones = Spoken.Split(' ').Select(s =>
        {
            bool suffix = s.EndsWith('r');
            string value = s.TrimEnd('r');
            string syllable = value[..^1];
            if (google) return value.Replace('5', '0') + (suffix ? " er0" : "");
            return syllable.Replace("üe", "ue").Replace('ü', 'v') + " " + value[^1] + (suffix ? " er 5" : "");
        });
        return $"<phoneme alphabet='{(google ? "pinyin" : "sapi")}' ph='{string.Join(" ", phones)}'>{SecurityElement.Escape(Hanzi)}</phoneme>";
    }
}
