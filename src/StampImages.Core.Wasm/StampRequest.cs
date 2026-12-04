using System.Drawing;
using System.Globalization;
using System.Text.Json.Serialization;

namespace StampImages.Core.Wasm;

internal sealed class StampRequest
{
    private const int MaxImageDimension = 4096;

    public string? Kind { get; init; }
    public int? Width { get; init; }
    public int? Height { get; init; }
    public MarginRequest? Margin { get; init; }
    public string? Color { get; init; }
    public bool? Filled { get; init; }
    public string? Edge { get; init; }
    public int? EdgeWidth { get; init; }
    public int? DoubleEdgeOffset { get; init; }
    public int? Rotation { get; init; }
    public string[]? Effects { get; init; }
    public TextRequest? Text { get; init; }
    public string? Orientation { get; init; }
    public int? CornerRadius { get; init; }
    public TextRequest? TopText { get; init; }
    public TextRequest? MiddleText { get; init; }
    public TextRequest? BottomText { get; init; }
    public int? DividerWidth { get; init; }
    public int? TopBottomTextOffset { get; init; }

    internal BaseStamp ToStamp()
    {
        BaseStamp stamp = Kind switch
        {
            "circle" => new CircularStamp
            {
                Text = Text?.ToStampText()!,
                TextOrientationType = GetOrientation()
            },
            "rectangle" => CreateRectangle(),
            "three-area-circle" => CreateThreeAreaCircle(),
            _ => throw new ArgumentException("kind must be circle, rectangle, or three-area-circle.")
        };

        var width = Width ?? stamp.Size.Width;
        var height = Height ?? stamp.Size.Height;
        var horizontal = Margin?.Horizontal ?? stamp.Margin.LeftRight;
        var vertical = Margin?.Vertical ?? stamp.Margin.TopBottom;
        if (width <= 0 || height <= 0 || horizontal < 0 || vertical < 0)
        {
            throw new ArgumentException("Width and height must be positive and margins must be non-negative.");
        }

        stamp.Size = new Size(width, height);
        stamp.Margin = new StampMargin(vertical, horizontal);
        if (Color is { } color)
        {
            if (color.Length != 7 || color[0] != '#' ||
                !int.TryParse(color.AsSpan(1), NumberStyles.AllowHexSpecifier, CultureInfo.InvariantCulture, out int rgb))
            {
                throw new ArgumentException("color must be in #RRGGBB format.");
            }

            stamp.Color = System.Drawing.Color.FromArgb(rgb | unchecked((int)0xff000000));
        }

        stamp.IsFillColor = Filled ?? stamp.IsFillColor;
        stamp.EdgeType = Edge switch
        {
            null => stamp.EdgeType,
            "single" => StampEdgeType.Single,
            "double" => StampEdgeType.Double,
            _ => throw new ArgumentException("edge must be single or double.")
        };
        stamp.EdgeWidth = EdgeWidth ?? stamp.EdgeWidth;
        stamp.DoubleEdgeOffset = DoubleEdgeOffset ?? stamp.DoubleEdgeOffset;
        stamp.RotationAngle = Rotation ?? stamp.RotationAngle;
        ValidateGeometry(stamp);

        foreach (var effect in Effects ?? [])
        {
            stamp.EffectTypes.Add(effect switch
            {
                "noise" => StampEffectType.Noise,
                "grunge" => StampEffectType.Grunge,
                _ => throw new ArgumentException("effects can contain noise and grunge.")
            });
        }

        return stamp;
    }

    private static void ValidateGeometry(BaseStamp stamp)
    {
        if (stamp.EdgeWidth < 0 || stamp.DoubleEdgeOffset < 0
            || stamp is RectangleStamp { EdgeRadius: < 0 }
            || stamp is ThreeAreaCircularStamp { DividerWidth: < 0 } or ThreeAreaCircularStamp { TopBottomTextOffset: < 0 })
        {
            throw new ArgumentException("Border widths, radii and offsets must be non-negative.");
        }

        int diameter = Math.Min(stamp.Size.Width, stamp.Size.Height);
        double radius = stamp is ThreeAreaCircularStamp ? diameter / 2 : diameter / 2.0;
        if (stamp.EdgeType == StampEdgeType.Double && stamp.DoubleEdgeOffset >= radius)
        {
            throw new ArgumentException("The double border must fit inside the stamp.");
        }

        long width = stamp.Size.Width + 2L * stamp.Margin.LeftRight;
        long height = stamp.Size.Height + 2L * stamp.Margin.TopBottom;
        if (width <= MaxImageDimension && height <= MaxImageDimension)
        {
            var canvasSize = new Size((int)width, (int)height);
            if (stamp is RectangleStamp || stamp is CircularStamp && stamp.Size.Width != stamp.Size.Height)
            {
                canvasSize = canvasSize.GetRotatedContainerSize(stamp.RotationAngle);
            }

            if (canvasSize.Width <= MaxImageDimension && canvasSize.Height <= MaxImageDimension)
            {
                return;
            }
        }

        throw new ArgumentException($"The rendered stamp, including margins and rotation, cannot exceed {MaxImageDimension} pixels on either side.");
    }

    private RectangleStamp CreateRectangle()
    {
        var stamp = new RectangleStamp
        {
            Text = Text?.ToStampText()!,
            TextOrientationType = GetOrientation()
        };
        stamp.EdgeRadius = CornerRadius ?? stamp.EdgeRadius;
        return stamp;
    }

    private ThreeAreaCircularStamp CreateThreeAreaCircle()
    {
        var stamp = new ThreeAreaCircularStamp
        {
            TopText = TopText?.ToStampText()!,
            MiddleText = MiddleText?.ToStampText()!,
            BottomText = BottomText?.ToStampText()!
        };
        stamp.DividerWidth = DividerWidth ?? stamp.DividerWidth;
        stamp.TopBottomTextOffset = TopBottomTextOffset ?? stamp.TopBottomTextOffset;
        return stamp;
    }

    private TextOrientationType GetOrientation() => Orientation switch
    {
        null or "horizontal" => TextOrientationType.Horizontal,
        "vertical" => TextOrientationType.Vertical,
        _ => throw new ArgumentException("orientation must be horizontal or vertical.")
    };
}

internal sealed record MarginRequest(int? Horizontal, int? Vertical);

internal sealed record TextRequest(string Value, float? Size)
{
    internal StampText? ToStampText()
    {
        if (string.IsNullOrEmpty(Value))
        {
            return null;
        }

        var text = new StampText(Value);
        text.Size = Size ?? text.Size;
        if (!float.IsFinite(text.Size) || text.Size <= 0)
        {
            throw new ArgumentException("Text size must be finite and positive.");
        }

        return text;
    }
}

[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
[JsonSerializable(typeof(StampRequest))]
internal sealed partial class StampJsonContext : JsonSerializerContext;
