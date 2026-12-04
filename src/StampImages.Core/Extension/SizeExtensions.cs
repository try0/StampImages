using System;
using System.Collections.Generic;
using System.Text;
using System.Drawing;

namespace StampImages.Core
{
    /// <summary>
    /// <see cref="Size"/> 拡張
    /// </summary>
    public static class SizeExtensions
    {

        /// <summary>
        /// 回転後のサイズを覆うサイズを取得します。
        /// </summary>
        /// <param name="size"></param>
        /// <param name="angle"></param>
        /// <returns></returns>
        public static Size GetRotatedContainerSize(this Size size, int angle)
        {
            angle = Math.Abs(angle % 180);
            if (angle == 0)
            {
                return size;
            }

            if (angle == 90)
            {
                return new Size(size.Height, size.Width);
            }

            double radians = StampUtils.ConvertToRadian(angle);
            double cosine = Math.Abs(Math.Cos(radians));
            double sine = Math.Sin(radians);
            int width = (int)Math.Ceiling(size.Width * cosine + size.Height * sine);
            int height = (int)Math.Ceiling(size.Height * cosine + size.Width * sine);
            return new Size(width, height);

        }
    }
}
