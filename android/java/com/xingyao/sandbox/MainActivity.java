package com.xingyao.sandbox;

import android.app.Activity;
import android.os.Bundle;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebChromeClient;
import android.webkit.ValueCallback;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.OpenableColumns;
import android.database.Cursor;
import android.widget.Toast;
import android.content.pm.ActivityInfo;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import android.util.Base64;

public class MainActivity extends Activity {
    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private static final int FILE_CHOOSER_REQUEST = 1001;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        webView = new WebView(this);
        setContentView(webView);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setDatabaseEnabled(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setBuiltInZoomControls(false);
        settings.setSupportZoom(false);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        }

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                String scheme = uri.getScheme();
                if ("http".equals(scheme) || "https".equals(scheme)) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                        return true;
                    } catch (Exception e) { return true; }
                }
                return false;
            }
        });
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> filePathCallback, FileChooserParams fileChooserParams) {
                MainActivity.this.filePathCallback = filePathCallback;
                Intent intent = fileChooserParams.createIntent();
                intent.setType("*/*");
                try {
                    startActivityForResult(Intent.createChooser(intent, "选择文档"), FILE_CHOOSER_REQUEST);
                } catch (Exception e) {
                    MainActivity.this.filePathCallback = null;
                    Toast.makeText(MainActivity.this, "无法打开文件选择器", Toast.LENGTH_SHORT).show();
                    return false;
                }
                return true;
            }
        });

        // 注入文件选择桥接
        webView.addJavascriptInterface(new Object() {
            @android.webkit.JavascriptInterface
            public void pickFile() {
                runOnUiThread(new Runnable() {
                    @Override public void run() {
                        Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                        intent.setType("*/*");
                        intent.addCategory(Intent.CATEGORY_OPENABLE);
                        try {
                            startActivityForResult(Intent.createChooser(intent, "选择文档"), FILE_CHOOSER_REQUEST);
                        } catch (Exception e) {
                            Toast.makeText(MainActivity.this, "无法打开文件选择器", Toast.LENGTH_SHORT).show();
                        }
                    }
                });
            }
        }, "AndroidFilePicker");

        // 注入横竖屏切换桥接
        webView.addJavascriptInterface(new Object() {
            @android.webkit.JavascriptInterface
            public void toggleOrientation() {
                runOnUiThread(new Runnable() {
                    @Override public void run() {
                        int current = getRequestedOrientation();
                        if (current == ActivityInfo.SCREEN_ORIENTATION_PORTRAIT ||
                            current == ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT) {
                            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE);
                        } else {
                            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
                        }
                    }
                });
            }
        }, "AndroidBridge");

        webView.loadUrl("file:///android_asset/index.html");
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == FILE_CHOOSER_REQUEST) {
            if (filePathCallback != null) {
                Uri[] results = null;
                if (resultCode == RESULT_OK && data != null) {
                    Uri uri = data.getData();
                    if (uri != null) results = new Uri[]{uri};
                }
                filePathCallback.onReceiveValue(results);
                filePathCallback = null;
            } else if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                // 通过 JS 桥接触发的选择
                final Uri uri = data.getData();
                new Thread(new Runnable() {
                    @Override public void run() {
                        try {
                            InputStream is = getContentResolver().openInputStream(uri);
                            if (is == null) return;
                            ByteArrayOutputStream bos = new ByteArrayOutputStream();
                            byte[] buf = new byte[8192];
                            int len;
                            while ((len = is.read(buf)) > 0) bos.write(buf, 0, len);
                            is.close();
                            final byte[] bytes = bos.toByteArray();
                            final String content = new String(bytes, StandardCharsets.UTF_8);
                            final String name = getFileName(uri);
                            final String isBinary = name.toLowerCase().endsWith(".docx") ? "1" : "0";
                            final String b64 = "1".equals(isBinary) ? Base64.encodeToString(bytes, Base64.NO_WRAP) : "";
                            runOnUiThread(new Runnable() {
                                @Override public void run() {
                                    String js = "window.__androidFileContent = " + toJson(content) + "; window.__androidFileName = " + toJson(name) + "; window.__androidFileBase64 = " + toJson(b64) + "; if(window.onAndroidFileLoaded) window.onAndroidFileLoaded();";
                                    webView.evaluateJavascript(js, null);
                                }
                            });
                        } catch (Exception e) {
                            runOnUiThread(new Runnable() {
                                @Override public void run() { Toast.makeText(MainActivity.this, "读取文件失败", Toast.LENGTH_SHORT).show(); }
                            });
                        }
                    }
                }).start();
            }
        }
    }

    private String getFileName(Uri uri) {
        String name = "document.txt";
        try {
            Cursor cursor = getContentResolver().query(uri, null, null, null, null);
            if (cursor != null && cursor.moveToFirst()) {
                int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) name = cursor.getString(idx);
                cursor.close();
            }
        } catch (Exception e) { }
        return name;
    }

    private String toJson(String s) {
        StringBuilder sb = new StringBuilder("\"");
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '\\': sb.append("\\\\"); break;
                case '"': sb.append("\\\""); break;
                case '\n': sb.append("\\n"); break;
                case '\r': sb.append("\\r"); break;
                case '\t': sb.append("\\t"); break;
                default:
                    if (c < 0x20) sb.append(String.format("\\u%04x", (int)c));
                    else sb.append(c);
            }
        }
        return sb.append("\"").toString();
    }

    @Override
    public void onBackPressed() {
        if (webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }
}
