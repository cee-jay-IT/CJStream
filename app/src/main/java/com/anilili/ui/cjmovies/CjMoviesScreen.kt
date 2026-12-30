package com.anilili.ui.cjmovies

import androidx.compose.foundation.background
import androidx.compose.foundation.focusable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.webkit.WebViewCompat
import coil.compose.AsyncImage
import com.anilili.BuildConfig
import com.anilili.R
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.util.Collections
import android.graphics.Color as AndroidColor
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient

private const val TMDB_API = "https://api.themoviedb.org/3"
private const val TMDB_IMG = "https://image.tmdb.org/t/p"
private const val VIDSRC_MOVIE = "https://vsembed.su/embed/movie/%d"
private const val VIDSRC_TV = "https://vsembed.su/embed/tv/%d/%d/%d"

data class CjMovie(
    val id: Int,
    val title: String,
    val overview: String,
    val poster: String?,
    val backdrop: String?,
    val rating: String,
    val year: String,
    val isTv: Boolean = false,
)

private val client = OkHttpClient()

private suspend fun tmdbGet(path: String): JSONObject? = withContext(Dispatchers.IO) {
    val token = BuildConfig.TMDB_READ_TOKEN
    if (token.isBlank()) return@withContext null
    runCatching {
        val req = Request.Builder()
            .url("$TMDB_API$path")
            .header("Authorization", "Bearer $token")
            .header("Accept", "application/json")
            .build()
        client.newCall(req).execute().use { response ->
            if (!response.isSuccessful) return@use null
            JSONObject(response.body?.string().orEmpty())
        }
    }.getOrNull()
}

private fun parseMovies(json: JSONObject?, isTv: Boolean = false): List<CjMovie> {
    val arr = json?.optJSONArray("results") ?: return emptyList()
    return (0 until arr.length()).mapNotNull { i ->
        val o = arr.optJSONObject(i) ?: return@mapNotNull null
        val id = o.optInt("id", -1)
        if (id < 0) return@mapNotNull null
        val title = o.optString(if (isTv) "name" else "title", "")
        if (title.isBlank()) return@mapNotNull null
        val date = o.optString(if (isTv) "first_air_date" else "release_date", "")
        CjMovie(
            id = id,
            title = title,
            overview = o.optString("overview", ""),
            poster = o.optString("poster_path", "").takeIf { it.isNotBlank() },
            backdrop = o.optString("backdrop_path", "").takeIf { it.isNotBlank() },
            rating = o.optDouble("vote_average", 0.0).let { if (it > 0) "★ %.1f".format(it) else "" },
            year = date.take(4),
            isTv = isTv,
        )
    }
}

private suspend fun loadMovieRows(): Triple<List<CjMovie>, List<CjMovie>, List<CjMovie>> {
    val trending = parseMovies(tmdbGet("/trending/movie/week?page=1"))
    val popular = parseMovies(tmdbGet("/movie/popular?language=en-US&page=1"))
    val series = parseMovies(tmdbGet("/trending/tv/week?page=1"), isTv = true)
    return Triple(trending, popular, series)
}

private suspend fun searchMovies(query: String): List<CjMovie> {
    if (query.isBlank()) return emptyList()
    val q = java.net.URLEncoder.encode(query, "UTF-8")
    return parseMovies(tmdbGet("/search/multi?query=$q&include_adult=false")) +
        parseMovies(tmdbGet("/search/movie?query=$q&include_adult=false")) +
        parseMovies(tmdbGet("/search/tv?query=$q"), isTv = true)
}

/** CJ Stream Movies: TMDb catalog with exactly one source — VidSrc. */
@Composable
fun CjMoviesScreen(onBack: () -> Unit) {
    var trending by remember { mutableStateOf<List<CjMovie>>(emptyList()) }
    var popular by remember { mutableStateOf<List<CjMovie>>(emptyList()) }
    var series by remember { mutableStateOf<List<CjMovie>>(emptyList()) }
    var selected by remember { mutableStateOf<CjMovie?>(null) }
    var playingUrl by remember { mutableStateOf<String?>(null) }
    var query by remember { mutableStateOf("") }
    var searchResults by remember { mutableStateOf<List<CjMovie>>(emptyList()) }

    LaunchedEffect(Unit) {
        val rows = loadMovieRows()
        trending = rows.first; popular = rows.second; series = rows.third
    }
    LaunchedEffect(query) {
        searchResults = if (query.length >= 2) searchMovies(query).distinctBy { it.id to it.isTv } else emptyList()
    }

    val playFocus = remember { FocusRequester() }
    LaunchedEffect(selected) { if (selected != null) playFocus.requestFocus() }

    when {
        playingUrl != null -> CjVidSrcPlayer(url = playingUrl!!, title = selected?.title.orEmpty(), onBack = { playingUrl = null })
        selected != null -> CjMovieDetail(movie = selected!!, playFocus = playFocus, onBack = { selected = null }) {
            playingUrl = if (selected!!.isTv) VIDSRC_TV.format(selected!!.id, 1, 1) else VIDSRC_MOVIE.format(selected!!.id)
        }
        else -> {
            LazyColumn(
                modifier = Modifier.fillMaxSize().background(Color(0xFF0B0B0D)),
                contentPadding = PaddingValues(bottom = 48.dp),
            ) {
                item {
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 40.dp, vertical = 24.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text("CJ STREAM  ·  MOVIES", color = Color.White, fontSize = 24.sp, fontWeight = FontWeight.Black)
                        Spacer(Modifier.width(24.dp))
                        Button(onClick = onBack) { Text("Anime") }
                        Spacer(Modifier.width(12.dp))
                        androidx.compose.foundation.text.BasicTextField(
                            value = query,
                            onValueChange = { query = it },
                            modifier = Modifier
                                .weight(1f)
                                .height(44.dp)
                                .clip(RoundedCornerShape(12.dp))
                                .background(Color(0xFF1D1D22))
                                .padding(horizontal = 16.dp, vertical = 10.dp)
                                .focusable(),
                            singleLine = true,
                            textStyle = androidx.compose.ui.text.TextStyle(color = Color.White, fontSize = 15.sp),
                        )
                    }
                }
                if (query.length >= 2) {
                    item { CjMovieRow("Results", searchResults.distinctBy { it.title }) { selected = it } }
                } else {
                    item { CjMovieRow("Trending Movies", trending) { selected = it } }
                    item { CjMovieRow("Popular Movies", popular) { selected = it } }
                    item { CjMovieRow("Trending Series", series) { selected = it } }
                }
            }
        }
    }
}

@Composable
private fun CjMovieRow(title: String, items: List<CjMovie>, onClick: (CjMovie) -> Unit) {
    if (items.isEmpty()) return
    Column(Modifier.padding(vertical = 12.dp)) {
        Text(title, color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 40.dp))
        Spacer(Modifier.height(12.dp))
        LazyRow(contentPadding = PaddingValues(horizontal = 40.dp), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
            items(items) { movie ->
                Column(
                    modifier = Modifier
                        .width(180.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(Color(0xFF17171B))
                        .focusable()
                        .padding(6.dp),
                ) {
                    AsyncImage(
                        model = movie.poster?.let { "$TMDB_IMG/w342$it" },
                        contentDescription = movie.title,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxWidth().aspectRatio(2f / 3f).clip(RoundedCornerShape(8.dp)),
                    )
                    Text(movie.title, color = Color.White, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 6.dp))
                    Text(listOfNotNull(movie.year, movie.rating).joinToString(" · "), color = Color(0xFFAAAAAA), fontSize = 11.sp)
                }
            }
        }
    }
}

@Composable
private fun CjMovieDetail(movie: CjMovie, playFocus: FocusRequester, onBack: () -> Unit, onPlay: () -> Unit) {
    Box(Modifier.fillMaxSize().background(Color(0xFF0B0B0D))) {
        AsyncImage(
            model = movie.backdrop?.let { "$TMDB_IMG/w1280$it" },
            contentDescription = null,
            contentScale = ContentScale.Crop,
            modifier = Modifier.fillMaxSize(),
        )
        Box(
            Modifier.fillMaxSize().background(
                Brush.verticalGradient(listOf(Color(0xAA000000), Color(0xCC0B0B0D), Color(0xFF0B0B0D)))
            )
        )
        Column(Modifier.fillMaxSize().padding(48.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            Button(onClick = onBack) { Text("← Back") }
            Spacer(Modifier.height(120.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(24.dp)) {
                AsyncImage(
                    model = movie.poster?.let { "$TMDB_IMG/w500$it" },
                    contentDescription = movie.title,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.width(220.dp).aspectRatio(2f / 3f).clip(RoundedCornerShape(12.dp)),
                )
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(movie.title, color = Color.White, fontSize = 34.sp, fontWeight = FontWeight.Black)
                    Text(listOfNotNull(movie.year, movie.rating).joinToString(" · "), color = Color(0xFFCCCCCC), fontSize = 14.sp)
                    Text(movie.overview, color = Color(0xFFDDDDDD), fontSize = 14.sp, maxLines = 6, overflow = TextOverflow.Ellipsis)
                    Spacer(Modifier.height(16.dp))
                    Button(
                        onClick = onPlay,
                        modifier = Modifier
                            .height(60.dp)
                            .focusRequester(playFocus),
                        colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Color.Black),
                        shape = RoundedCornerShape(14.dp),
                    ) { Text("▶  Play", fontSize = 20.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 28.dp)) }
                }
            }
        }
    }
}

private val CJ_EMBED_BRIDGE = """
(function(){
  if(window.__cjEmbedBridge) return; window.__cjEmbedBridge = true;
  function v(){ return document.querySelector('video'); }
  function post(){ var x=v(); if(!x) return; try{ window.parent.postMessage({source:'cj-embed',type:'state',playing:!x.paused,time:x.currentTime,duration:x.duration||0,volume:x.volume},'*'); }catch(e){} }
  setInterval(post,500);
  window.addEventListener('message',function(e){
    var d=e.data; if(!d||d.source!=='cj-remote') return; var x=v(); if(!x) return;
    if(d.type==='toggle'){ if(x.paused) x.play().catch(function(){}); else x.pause(); }
    else if(d.type==='seek'){ x.currentTime=Math.max(0,Math.min(x.duration||Infinity,x.currentTime+Number(d.value||0))); }
    else if(d.type==='volume'){ x.volume=Math.max(0,Math.min(1,Math.round((x.volume+Number(d.value||0))*10)/10)); }
    post();
  });
  ['play','pause','timeupdate','loadedmetadata'].forEach(function(ev){ document.addEventListener(ev,post,true); });
})();
""".trimIndent()

/** VidSrc player with the box-free TV HUD (no source picker, no cycling). */
@Composable
private fun CjVidSrcPlayer(url: String, title: String, onBack: () -> Unit) {
    val webRef = remember { mutableStateOf<WebView?>(null) }
    var playing by remember { mutableStateOf(false) }
    var time by remember { mutableStateOf(0.0) }
    var duration by remember { mutableStateOf(0.0) }
    val context = LocalContext.current
    val blockedHosts = remember {
        runCatching {
            context.assets.open("adblock_hosts.txt").bufferedReader().useLines { lines ->
                lines.map { it.trim().lowercase() }
                    .filter { it.isNotEmpty() && !it.startsWith("#") && !it.startsWith("!") }
                    .toSet()
            }
        }.getOrDefault(emptySet())
    }
    fun isBlocked(host: String?): Boolean {
        var h = host?.lowercase() ?: return false
        while (true) {
            if (h in blockedHosts) return true
            val dot = h.indexOf('.')
            if (dot < 0) return false
            h = h.substring(dot + 1)
        }
    }
    val mainHandler = remember { android.os.Handler(android.os.Looper.getMainLooper()) }
    val stateBridge = remember {
        object {
            @android.webkit.JavascriptInterface
            fun onState(isPlaying: Boolean, currentTime: Double, totalDuration: Double) {
                mainHandler.post {
                    playing = isPlaying
                    time = currentTime
                    duration = totalDuration
                }
            }
        }
    }

    Box(Modifier.fillMaxSize().background(Color.Black)) {
        AndroidView(
            factory = { ctx ->
                WebView(ctx).apply {
                    settings.javaScriptEnabled = true
                    settings.domStorageEnabled = true
                    settings.mediaPlaybackRequiresUserGesture = false
                    setBackgroundColor(AndroidColor.BLACK)
                    settings.setSupportMultipleWindows(false)
                    settings.javaScriptCanOpenWindowsAutomatically = false
                    // No browser launch, no intent:// redirects, no ad popups (matches Anilife's policy).
                    webViewClient = object : WebViewClient() {
                        override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                            val uri = request?.url ?: return true
                            val scheme = uri.scheme ?: return true
                            val host = uri.host ?: return true
                            if (scheme != "http" && scheme != "https") return true
                            if (isBlocked(host)) return true
                            if (host == "localhost" || host == "127.0.0.1") return false
                            // Only the VidSrc embed origin may navigate at top level; every other
                            // external hop (including Google/browser redirects) is dropped.
                            return host != java.net.URI(url).host
                        }

                        override fun shouldInterceptRequest(
                            view: WebView?,
                            request: WebResourceRequest?,
                        ): android.webkit.WebResourceResponse? {
                            val host = request?.url?.host ?: return null
                            return if (isBlocked(host)) {
                                android.webkit.WebResourceResponse("text/plain", "utf-8", java.io.ByteArrayInputStream(ByteArray(0)))
                            } else null
                        }
                    }
                    addJavascriptInterface(stateBridge, "CJMovieHud")
                    WebViewCompat.addDocumentStartJavaScript(
                        this,
                        "(function(){if(location.hostname==='localhost'||location.hostname==='127.0.0.1'){" +
                            "window.addEventListener('message',function(e){var d=e.data;if(d&&d.source==='cj-embed'&&d.type==='state'){" +
                            "try{CJMovieHud.onState(!!d.playing,Number(d.time)||0,Number(d.duration)||0)}catch(err){}}});}})();",
                        Collections.singleton("*")
                    )
                    WebViewCompat.addDocumentStartJavaScript(this, CJ_EMBED_BRIDGE, Collections.singleton("*"))
                    loadUrl(url)
                    webRef.value = this
                }
            },
            modifier = Modifier.fillMaxSize(),
        )
        Box(
            Modifier.fillMaxSize().background(
                Brush.verticalGradient(listOf(Color(0x99000000), Color.Transparent, Color.Transparent, Color(0xCC000000)))
            )
        )
        Column(Modifier.fillMaxSize().padding(horizontal = 48.dp, vertical = 24.dp), verticalArrangement = Arrangement.SpaceBetween) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(20.dp)) {
                Button(onClick = onBack) { Text("← Back") }
                Text(title, color = Color.White, fontSize = 18.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                Text("VidSrc", color = Color(0xFFAAAAAA), fontSize = 12.sp)
            }
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text("%02d:%02d".format((time / 60).toInt(), (time % 60).toInt()), color = Color.White, fontSize = 12.sp)
                    Box(Modifier.weight(1f).height(4.dp).clip(RoundedCornerShape(99.dp)).background(Color(0x44FFFFFF))) {
                        if (duration > 0) Box(Modifier.fillMaxWidth((time / duration).toFloat().coerceIn(0f, 1f)).height(4.dp).background(Color.White))
                    }
                    Text("%02d:%02d".format((duration / 60).toInt(), (duration % 60).toInt()), color = Color.White, fontSize = 12.sp)
                }
                Row(horizontalArrangement = Arrangement.spacedBy(24.dp), verticalAlignment = Alignment.CenterVertically) {
                    fun cmd(type: String, value: Double = 0.0) {
                        webRef.value?.evaluateJavascript(
                            "(function(){var f=document.querySelector('iframe');if(f&&f.contentWindow)f.contentWindow.postMessage({source:'cj-remote',type:'$type',value:$value},'*');window.postMessage({source:'cj-remote',type:'$type',value:$value},'*');})()",
                            null
                        )
                    }
                    Button(onClick = { cmd("seek", -10.0) }) { Text("↺ 10") }
                    Button(onClick = { cmd("toggle") }) { Text(if (playing) "⏸" else "▶") }
                    Button(onClick = { cmd("seek", 10.0) }) { Text("10 ↻") }
                    Spacer(Modifier.weight(1f))
                    Text("D-pad / OK: play-pause  ·  Back: exit", color = Color(0xFFBBBBBB), fontSize = 11.sp)
                }
            }
        }
    }
}
