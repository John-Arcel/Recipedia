namespace Recipedia.Services;

public record ToastNotification(string Id, string Type, string Message);

public class ToastService
{
    private readonly List<ToastNotification> _toasts = [];
    public IReadOnlyList<ToastNotification> Toasts => _toasts;
    public event Action? OnChange;

    public void ShowSuccess(string message) => Add("success", message);
    public void ShowError(string message) => Add("error", message);

    private void Add(string type, string message)
    {
        var id = Guid.NewGuid().ToString("N");
        _toasts.Add(new ToastNotification(id, type, message));
        OnChange?.Invoke();

        _ = Task.Run(async () =>
        {
            await Task.Delay(4000);
            Dismiss(id);
        });
    }

    public void Dismiss(string id)
    {
        var idx = _toasts.FindIndex(t => t.Id == id);
        if (idx >= 0)
        {
            _toasts.RemoveAt(idx);
            OnChange?.Invoke();
        }
    }
}
