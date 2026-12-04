using Microsoft.VisualStudio.TestTools.UnitTesting;
using StampImages.Core;
using StampImages.Core.SkiaSharp;
using System;
using System.Drawing;

namespace StampImages.Test.Net.SkiaSharp
{
    [TestClass]
    public class StampFactoryTests
    {
        [DataTestMethod]
        [DataRow(45, 215, 215)]
        [DataRow(90, 92, 212)]
        [DataRow(-120, 186, 230)]
        [DataRow(270, 92, 212)]
        public void CreateKeepsRotatedStampsInsideTheBitmap(int angle, int width, int height)
        {
            using var factory = new StampImageFactory();
            BaseStamp[] stamps = { new CircularStamp(), new RectangleStamp(), new ThreeAreaCircularStamp() };
            foreach (BaseStamp stamp in stamps)
            {
                stamp.Size = new Size(200, 80);
                stamp.RotationAngle = angle;

                using var bitmap = factory.Create(stamp);
                string kind = stamp.GetType().Name;
                var expectedSize = stamp is ThreeAreaCircularStamp ? new Size(212, 92) : new Size(width, height);
                Assert.AreEqual(expectedSize, new Size(bitmap.Width, bitmap.Height), kind);
                Assert.IsTrue(Array.Exists(bitmap.Pixels, pixel => pixel.Alpha > 0), kind);
                for (int x = 0; x < bitmap.Width; x++)
                {
                    Assert.AreEqual(0, (int)bitmap.GetPixel(x, 0).Alpha, kind);
                    Assert.AreEqual(0, (int)bitmap.GetPixel(x, bitmap.Height - 1).Alpha, kind);
                }
                for (int y = 0; y < bitmap.Height; y++)
                {
                    Assert.AreEqual(0, (int)bitmap.GetPixel(0, y).Alpha, kind);
                    Assert.AreEqual(0, (int)bitmap.GetPixel(bitmap.Width - 1, y).Alpha, kind);
                }
            }
        }
    }
}
