package config

import (
	"flag"
	"fmt"
	"net"
	"os"
	"strconv"
	"time"

	"github.com/wsand02/heheserver/internal/thumbgen"
	"github.com/wsand02/heheserver/internal/utils"
)

const (
	portDesc                 string = "The port the server will run on."
	hostDesc                 string = "The host the server will run on."
	defaultPort              int    = 3400
	defaultDir               string = "./"
	defaultHost              string = "0.0.0.0"
	galleryDesc              string = "Enables the embedded gallery page."
	defaultGalleryFlag       bool   = false
	resizeDesc               string = "Enables the image resizing endpoint (uses ffmpeg if present, otherwise a pure-Go fallback); also enables video thumbnails when ffmpeg is on PATH."
	defaultSplit             int    = 48
	splitDesc                string = "Max items per page for gallery pagination."
	defaultResizeFlag        bool   = false
	noInfiniteScrollDesc     string = "Disable infinite scroll in the gallery; always use paginated navigation even with JavaScript enabled."
	defaultNoInfiniteScroll  bool   = false
	defaultIgnoreCacheSize   int64  = 16
	ignoreCacheSizeDesc      string = "Size of ignore cache in megabytes."
	defaultResizeCacheSize   int64  = 1000
	resizeCacheSizeDesc      string = "Size of resize cache in megabytes."
	defaultVidThumbCacheSize int64  = 1000
	vidThumbCacheSizeDesc    string = "Size of video thumbnail cache in megabytes."
)

type Config struct {
	HTTPS             bool
	HTTPSTTL          time.Duration
	Port              int
	Host              string
	Gallery           bool
	Resize            bool
	VideoSheets       bool
	ThumbWorkers      int
	NoInfiniteScroll  bool
	Directory         string
	Split             int
	FFmpegExists      bool
	IgnoreCacheSize   int64
	VidThumbCacheSize int64
	ResizeCacheSize   int64
}

func NewConfig(port, split int, gallery, resize, noInfiniteScroll bool, directory, host string, igncsize, rszcsize, vidthmbcsize int64) (*Config, error) {
	if split < 1 {
		return nil, fmt.Errorf("Split has to be greater than 0")
	}
	// prevents infinite loop incase i accidentally add a slash to directory on windows
	_, err := os.Stat(directory)
	if err != nil {
		return nil, fmt.Errorf("directory does not exist: %w", err)
	}

	return &Config{
		Port:              port,
		Host:              host,
		Directory:         directory,
		Gallery:           gallery,
		Resize:            resize,
		ThumbWorkers:      thumbgen.DefaultMaxConcurrent,
		NoInfiniteScroll:  noInfiniteScroll,
		Split:             split,
		FFmpegExists:      utils.FFmpegExists(),
		IgnoreCacheSize:   igncsize,
		VidThumbCacheSize: vidthmbcsize,
		ResizeCacheSize:   rszcsize,
	}, nil
}

func (c *Config) GetAddress() string {
	if net.ParseIP(c.Host) != nil {
		return net.JoinHostPort(c.Host, strconv.Itoa(c.Port))
	}
	return fmt.Sprintf("%s:%v", c.Host, c.Port)
}

// GetDisplayURLs returns the human-facing URLs the server is reachable at:
// always a localhost URL, plus a LAN URL unless the server is only bound
// to a loopback address.
func (c *Config) GetDisplayURLs() []string {
	scheme := "http://"
	if c.HTTPS {
		scheme = "https://"
	}
	urls := []string{scheme + net.JoinHostPort("localhost", strconv.Itoa(c.Port))}
	switch c.Host {
	case "127.0.0.1", "localhost", "::1":
		return urls
	case "0.0.0.0", "":
		if ip, err := utils.GetLocalIP(); err == nil {
			urls = append(urls, scheme+net.JoinHostPort(ip, strconv.Itoa(c.Port)))
		}
	default:
		urls = append(urls, scheme+c.GetAddress())
	}
	return urls
}

func ParseFromFlags() (*Config, error) {
	https := flag.Bool("https", false, "Serve HTTPS with an ephemeral self-signed certificate.")
	ttl := flag.Duration("https-ttl", 24*time.Hour, "Lifetime of each in-memory HTTPS certificate (minimum 1s).")
	port := flag.Int("port", defaultPort, portDesc)
	host := flag.String("host", defaultHost, hostDesc)
	gallery := flag.Bool("gallery", defaultGalleryFlag, galleryDesc)
	resize := flag.Bool("resize", defaultResizeFlag, resizeDesc)
	videoSheets := flag.Bool("video-sheets", false, "Use 2x2 video contact sheets; requires -resize and ffmpeg.")
	thumbWorkers := flag.Int("thumb-workers", thumbgen.DefaultMaxConcurrent, "Maximum concurrent image resize and video preview jobs (must be positive).")
	noInfiniteScroll := flag.Bool("no-infinite-scroll", defaultNoInfiniteScroll, noInfiniteScrollDesc)
	split := flag.Int("split", defaultSplit, splitDesc)
	ignoreCacheSize := flag.Int64("igncache", defaultIgnoreCacheSize, ignoreCacheSizeDesc)
	resizeCacheSize := flag.Int64("rescache", defaultResizeCacheSize, resizeCacheSizeDesc)
	vidThumbCacheSize := flag.Int64("vidtcache", defaultVidThumbCacheSize, vidThumbCacheSizeDesc)
	// Define short flags
	flag.BoolVar(videoSheets, "vs", false, "Alias for -video-sheets.")
	flag.IntVar(thumbWorkers, "tb", thumbgen.DefaultMaxConcurrent, "Alias for -thumb-workers.")
	flag.IntVar(port, "p", defaultPort, portDesc)
	flag.StringVar(host, "h", defaultHost, hostDesc)
	flag.IntVar(split, "s", defaultSplit, splitDesc)
	flag.BoolVar(gallery, "g", defaultGalleryFlag, galleryDesc)
	flag.BoolVar(resize, "r", defaultResizeFlag, resizeDesc)
	flag.Parse()
	if *ttl < time.Second {
		return nil, fmt.Errorf("https-ttl must be at least 1s")
	}
	if *thumbWorkers < 1 {
		return nil, fmt.Errorf("thumb-workers must be greater than 0")
	}

	dirToServe := flag.Arg(0)
	if len(dirToServe) == 0 {
		dirToServe = defaultDir
	}
	cfg, err := NewConfig(*port, *split, *gallery, *resize, *noInfiniteScroll, dirToServe, *host, *ignoreCacheSize, *resizeCacheSize, *vidThumbCacheSize)
	if err != nil {
		return nil, err
	}
	cfg.HTTPS = *https
	cfg.HTTPSTTL = *ttl
	cfg.VideoSheets = *videoSheets
	cfg.ThumbWorkers = *thumbWorkers
	return cfg, nil
}
