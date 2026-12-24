# Nothing that runs here is to reach YouTube or any of the other services Seedee asks, so their names lead nowhere.
$names = @(
  'youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtubei.googleapis.com', 'i.ytimg.com', 'yt3.ggpht.com',
  'yt3.googleusercontent.com', 'lh3.googleusercontent.com', 'redirector.googlevideo.com', 'rr1.googlevideo.com', 'translate.googleapis.com', 'amp.shazam.com',
  'musicbrainz.org', 'coverartarchive.org', 'archive.org', 'lrclib.net', 'api.betterlyrics.org', 'lyrics.kugou.com', 'music.163.com', 'lrc.red',
  'unison.boidu.dev', 'lyricsplus.binimum.org', 'api.lyrics.ovh', 'www.reddit.com', 'souloverai.com', 'raw.githubusercontent.com',
  'ws.audioscrobbler.com', 'www.last.fm', 'api.listenbrainz.org'
)
Add-Content -Path "$env:SystemRoot\System32\drivers\etc\hosts" -Value ($names | ForEach-Object { "0.0.0.0 $_"; ":: $_" })
Clear-DnsClientCache
# (Windows doesn't resolve a name that leads to 0.0.0.0 at all, which will do.)
node -e "require('dns').lookup('music.youtube.com', { all: true }, (e, a) => { console.log('music.youtube.com is now', e?.code ?? a); process.exit(e || a.every((x) => ['0.0.0.0', '::'].includes(x.address)) ? 0 : 1) })"
if ($LASTEXITCODE) { throw 'The names still lead somewhere' }
