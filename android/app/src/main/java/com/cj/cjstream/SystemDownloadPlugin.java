package com.cj.cjstream;

import android.Manifest;
import android.app.DownloadManager;
import android.content.Context;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;

import androidx.core.app.ActivityCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// Hands direct-file downloads to Android's DownloadManager, which keeps
// downloading after the app is closed and shows a notification with progress.
@CapacitorPlugin(name = "SystemDownload")
public class SystemDownloadPlugin extends Plugin {

    private DownloadManager manager() {
        return (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
    }

    @PluginMethod
    public void enqueue(PluginCall call) {
        String url = call.getString("url");
        if (url == null) {
            call.reject("url is required");
            return;
        }
        String filename = call.getString("filename", "video.mp4");
        String title = call.getString("title", filename);
        if (Build.VERSION.SDK_INT >= 33
                && getContext().checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            // progress/completion notification permission - the download still
            // works if it is denied, it just runs silently
            ActivityCompat.requestPermissions(getActivity(), new String[] { Manifest.permission.POST_NOTIFICATIONS }, 101);
        }
        try {
            DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
            req.setTitle(title);
            req.setDescription("CJ Stream download");
            req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            // app external folder, same place the in-app downloader uses:
            // Android/data/com.cj.cjstream/files/CJStream/<name>
            req.setDestinationInExternalFilesDir(getContext(), null, "CJStream/" + filename);
            // many hosts reject DownloadManager's default user agent
            req.addRequestHeader("User-Agent",
                "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36");
            long id = manager().enqueue(req);
            JSObject ret = new JSObject();
            ret.put("id", id);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void query(PluginCall call) {
        long id = call.getLong("id", -1L);
        JSObject ret = new JSObject();
        try (Cursor c = manager().query(new DownloadManager.Query().setFilterById(id))) {
            if (c != null && c.moveToFirst()) {
                long done = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
                long total = c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
                int status = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                ret.put("downloaded", done);
                ret.put("total", total);
                ret.put("status", status == DownloadManager.STATUS_SUCCESSFUL ? "completed"
                    : status == DownloadManager.STATUS_FAILED ? "error" : "downloading");
            }
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void remove(PluginCall call) {
        long id = call.getLong("id", -1L);
        manager().remove(id);
        call.resolve();
    }
}
