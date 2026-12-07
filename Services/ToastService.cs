namespace Recipedia.Services;

public record ToastNotification(string Id, string Type, string Message);

public class ToastService
{
    private readonly object _lock = new();
    private readonly List<ToastNotification> _toasts = [];

    public IReadOnlyList<ToastNotification> Toasts
    {
        get
        {
            lock (_lock)
            {
                return _toasts.ToArray();
            }
        }
    }

    public event Action? OnChange;

    public void ShowSuccess(string message) => Add("success", message);
    public void ShowError(string message) => Add("error", message);

    private void Add(string type, string message)
    {
        if (string.IsNullOrWhiteSpace(message)) return;

        var id = Guid.NewGuid().ToString("N");
        lock (_lock)
        {
            if (_toasts.Count >= 4)
            {
                _toasts.RemoveAt(0);
            }
            _toasts.Add(new ToastNotification(id, type, message));
        }

        OnChange?.Invoke();
        _ = AutoDismissAsync(id);
    }

    private async Task AutoDismissAsync(string id)
    {
        try
        {
            await Task.Delay(4200);
            Dismiss(id);
        }
        catch
        {
            // Ignore timer cancellation
        }
    }

    public void Dismiss(string id)
    {
        bool removed;
        lock (_lock)
        {
            var idx = _toasts.FindIndex(t => t.Id == id);
            removed = idx >= 0;
            if (removed)
            {
                _toasts.RemoveAt(idx);
            }
        }

        if (removed)
        {
            OnChange?.Invoke();
        }
    }
}