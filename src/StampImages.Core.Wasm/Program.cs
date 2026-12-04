using System.Runtime.InteropServices.JavaScript;
using System.Runtime.Versioning;
using System.Text.Json;
using SkiaSharp;
using StampImages.Core.SkiaSharp;

namespace StampImages.Core.Wasm;

[SupportedOSPlatform("browser")]
internal static partial class Program
{
    private static void Main() { }

    [JSExport]
    internal static byte[] CreateStampPng(string requestJson, byte[] fontBytes)
    {
        var request = JsonSerializer.Deserialize(requestJson, StampJsonContext.Default.StampRequest)
            ?? throw new ArgumentException("A stamp object is required.");
        var stamp = request.ToStamp();

        using var fontData = fontBytes.Length == 0 ? null : SKData.CreateCopy(fontBytes);
        using var typeface = fontData is null ? null : SKTypeface.FromData(fontData);
        if (typeface is null)
        {
            if (fontBytes.Length != 0)
            {
                throw new ArgumentException("The font could not be read. Supply a TrueType or OpenType font.");
            }

            if (stamp is CircularStamp { Text: not null } or RectangleStamp { Text: not null }
                or ThreeAreaCircularStamp { TopText: not null }
                or ThreeAreaCircularStamp { MiddleText: not null }
                or ThreeAreaCircularStamp { BottomText: not null })
            {
                throw new ArgumentException("Supply a font to render stamp text.");
            }
        }

        using var factory = new StampImageFactory(new StampImageFactoryConfig
        {
            SKTypefaceProvider = _ => typeface!
        });
        using var bitmap = factory.Create(stamp);
        using var png = bitmap.Encode(SKEncodedImageFormat.Png, 100)
            ?? throw new InvalidOperationException("The stamp could not be encoded as PNG.");
        return png.ToArray();
    }
}
