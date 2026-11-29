using System.Text.Json;
using PhoneBox.Agent;
using Xunit;

public class NumpadTests
{
    private readonly AgentConfig config = new()
    {
        Pages =
        [
            new PageConfig
            {
                Id = "work", Enabled = true,
                Widgets =
                [
                    new WidgetConfig { Id = "allowed", Type = "numpad", Options = new() { ["control"] = JsonSerializer.SerializeToElement(true) } },
                    new WidgetConfig { Id = "disabled", Type = "numpad" },
                ],
            },
            new PageConfig { Id = "home", Enabled = true },
        ],
        Phones = [new PhoneConfig { Id = "limited", Pages = ["home"] }],
    };

    [Theory]
    [InlineData("numlock", 0x90, true)]
    [InlineData("numpad9", 0x69, false)]
    [InlineData("numpadenter", 0x0D, true)]
    public void SendsOneNativeKey(string key, byte vk, bool extended)
    {
        Assert.Equal(200, Numpad.Press(config, null, "work/allowed", key, keys =>
        {
            Assert.Equal(key, Assert.Single(keys));
            Assert.Equal([[key]], KeySender.Parse(key));
            Assert.Equal(vk, KeySender.WinVk(key));
            Assert.Equal(extended, KeySender.WinExtended(key));
            return true;
        }));
    }

    [Theory]
    [InlineData(null, "work/disabled", "numpad2", 403)]
    [InlineData("limited", "work/allowed", "numpad2", 403)]
    [InlineData(null, "work/missing", "numpad2", 403)]
    [InlineData(null, "work/allowed", "2", 400)]
    [InlineData(null, "work/allowed", "ctrl+numpad2", 400)]
    [InlineData(null, "work/allowed", "numpad2,numpad3", 400)]
    public void RejectsUnconfiguredWidgetsAndNonKeypadRequests(string? device, string widget, string key, int status) =>
        Assert.Equal(status, Numpad.Press(config, device, widget, key, _ => throw new Exception("Unexpected send")));

    [Fact]
    public void DisablingThePageRevokesControl()
    {
        config.Pages[0].Enabled = false;
        Assert.Equal(403, Numpad.Press(config, null, "work/allowed", "numpad2", _ => throw new Exception("Unexpected send")));
    }
}
