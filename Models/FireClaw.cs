using System;

namespace QuizApp.Models
{
    public static class FireClaw
    {
        public const float Launch = .24f, Contact = .47f, Finish = .96f;
        // Rectangles use the top-left origin of the shared PNG, feet on the bottom edge.
        public static readonly (int X, int Y, int W, int H)[] Frames =
        {
            (35, 15, 535, 545), (605, 172, 625, 380),
            (0, 638, 653, 473), (654, 725, 585, 409)
        };

        public static int Pose(float t) => t < 0 || t >= Finish ? 0 : t < Launch ? 1 : t < Contact + .09f ? 2 : 3;

        public static float Reach(float t)
        {
            if (t < 0 || t >= Finish) return 0;
            if (t < Launch) return -.055f * t / Launch;
            if (t < Contact) return -.055f + 1.055f * (t - Launch) / (Contact - Launch);
            float retreat = Math.Min(1, (t - Contact) / (Finish - Contact));
            return 1 - retreat * retreat * (3 - 2 * retreat);
        }

        public static float Lift(float t) => t <= Launch || t >= Finish ? 0 :
            (float)Math.Sin(Math.PI * (t - Launch) / (Finish - Launch));

        public const int SampleRate = 22050;
        public static float[] Sound(bool impact)
        {
            var samples = new float[(int)(SampleRate * (impact ? .18 : .23))];
            var noise = new Random(184);
            double smooth = 0;
            for (int i = 0; i < samples.Length; i++)
            {
                double t = (double)i / SampleRate, phase = (double)i / samples.Length;
                smooth += .21 * (noise.NextDouble() * 2 - 1 - smooth);
                double value = impact ? .45 * Math.Sin(2 * Math.PI * (123 * t - 230 * t * t)) + .55 * smooth : smooth;
                double envelope = impact ? Math.Min(1, t / .004) * Math.Exp(-6 * phase) : Math.Pow(Math.Sin(Math.PI * phase), 2);
                samples[i] = (float)(value * envelope * .6);
            }
            return samples;
        }
    }
}
