namespace PhoneBox.Agent;

internal static class Numpad
{
    internal static int Press(AgentConfig config, string? device, string widget, string key, Func<List<string>, bool> send)
    {
        if (PanelWidgets.Find(config, device, widget, "numpad")?.Bool("control") != true) return 403;
        if (key is not ("numpad0" or "numpad1" or "numpad2" or "numpad3" or "numpad4" or "numpad5" or
            "numpad6" or "numpad7" or "numpad8" or "numpad9" or "numpaddivide" or "numpadmultiply" or
            "numpadsubtract" or "numpadadd" or "numpaddecimal" or "numpadenter" or "numlock")) return 400;

        try { return send([key]) ? 200 : 503; }
        catch (InvalidOperationException) { return 503; }
    }
}
