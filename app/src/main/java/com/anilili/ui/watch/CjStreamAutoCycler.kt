package com.anilili.ui.watch

import com.anilili.data.ProviderCatalog
import com.anilili.diagnostics.DiagnosticsLog
import com.anilili.playback.PlaybackStatus
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * CJ Stream anime auto-cycling.
 *
 * For anime titles only, tries Anilife's servers in ProviderCatalog.cjStreamAnimeOrder()
 * (Miruro servers first, then Anivexa). Each server gets at least [SERVER_TIMEOUT_MS]
 * (30 s) to respond. A server counts as responding only when real playback has started
 * ([PlaybackStatus.isPlaying] stays true for [CONFIRM_PLAY_MS]). On the first response the
 * cycler stops permanently — no further source switching occurs. If every server fails,
 * the viewer gets a clear "no working server" status and can retry.
 */
internal class CjStreamAutoCycler(
    private val scope: CoroutineScope,
    private val candidates: List<Candidate>,
    private val onSelect: (Candidate) -> Unit,
    private val onStatus: (String?) -> Unit,
) {
    data class Candidate(val provider: String, val variantRoute: String, val label: String)

    companion object {
        const val SERVER_TIMEOUT_MS = 30_000L
        private const val CONFIRM_PLAY_MS = 1_500L
        private const val POLL_MS = 250L

        fun buildCandidates(
            options: List<WatchSourceOption>,
            hideAdult: Boolean = false,
        ): List<Candidate> = options
            .filter { ProviderCatalog.sourceOf(it.provider) == ProviderCatalog.Source.MIRURO ||
                ProviderCatalog.sourceOf(it.provider) == ProviderCatalog.Source.ANIVEXA }
            .filterNot { hideAdult && ProviderCatalog.isAdultOnly(it.provider) }
            .distinctBy { it.provider }
            .sortedBy { ProviderCatalog.cjStreamAnimeRank(it.provider) }
            .map { Candidate(it.provider, it.variant.route, ProviderCatalog.label(it.provider)) }
    }

    private var job: Job? = null
    var lockedProvider: String? = null
        private set

    fun start() {
        job?.cancel()
        job = scope.launch {
            DiagnosticsLog.event("CJ_STREAM_CYCLER start candidates=${candidates.size}")
            for (candidate in candidates) {
                if (lockedProvider != null) break
                onStatus("Trying ${candidate.label}… (30s)")
                DiagnosticsLog.event("CJ_STREAM_CYCLER trying ${candidate.provider}")
                onSelect(candidate)
                val responded = waitForResponse()
                if (responded) {
                    lockedProvider = candidate.provider
                    onStatus("Playing via ${candidate.label}")
                    DiagnosticsLog.event("CJ_STREAM_CYCLER locked ${candidate.provider}")
                    break
                }
                DiagnosticsLog.event("CJ_STREAM_CYCLER timeout ${candidate.provider}")
            }
            if (lockedProvider == null) {
                onStatus("No working anime server found — press Back and retry")
                DiagnosticsLog.event("CJ_STREAM_CYCLER exhausted")
            }
        }
    }

    fun stop() {
        job?.cancel()
        job = null
    }

    private suspend fun waitForResponse(): Boolean {
        val deadline = System.currentTimeMillis() + SERVER_TIMEOUT_MS
        var playingSince = 0L
        while (System.currentTimeMillis() < deadline) {
            // A manual source change by the viewer cancels this auto-cycle.
            if (lockedProvider == null && !isActive) return false
            if (PlaybackStatus.isPlaying.value) {
                if (playingSince == 0L) playingSince = System.currentTimeMillis()
                if (System.currentTimeMillis() - playingSince >= CONFIRM_PLAY_MS) return true
            } else {
                playingSince = 0L
            }
            delay(POLL_MS)
        }
        return false
    }

    @Volatile
    var isActive = true
}
