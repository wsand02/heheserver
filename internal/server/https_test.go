package server

import (
	"bytes"
	"crypto/tls"
	"crypto/x509"
	"errors"
	"net"
	"net/http"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

func TestEphemeralTLS(t *testing.T) {
	now := time.Now().Truncate(time.Second)
	urls := []string{"https://localhost:3400", "https://192.168.1.5:3400"}
	cfg, err := ephemeralTLS(urls, 24*time.Hour, func() time.Time { return now })
	if err != nil {
		t.Fatal(err)
	}
	first, err := cfg.GetCertificate(nil)
	if err != nil {
		t.Fatal(err)
	}
	leaf, err := x509.ParseCertificate(first.Certificate[0])
	if err != nil {
		t.Fatal(err)
	}
	if !leaf.NotAfter.Equal(now.Add(24 * time.Hour)) {
		t.Fatal(leaf.NotAfter)
	}
	for _, host := range []string{"localhost", "127.0.0.1", "::1", "192.168.1.5"} {
		if err := leaf.VerifyHostname(host); err != nil {
			t.Fatal(err)
		}
	}
	now = leaf.NotAfter.Add(-time.Second)
	if cert, err := cfg.GetCertificate(nil); err != nil || cert != first {
		t.Fatal("premature rotation", err)
	}
	now = leaf.NotAfter
	var wg sync.WaitGroup
	for range 10 {
		wg.Go(func() {
			cert, err := cfg.GetCertificate(nil)
			if err != nil || cert == first {
				t.Error("failed renewal", err)
			}
		})
	}
	wg.Wait()
}

func TestEphemeralTLSHandshakeRotation(t *testing.T) {
	const ttl = time.Hour
	start := time.Now().Truncate(time.Second)
	var elapsed atomic.Int64
	now := func() time.Time { return start.Add(time.Duration(elapsed.Load())) }

	cfg, err := ephemeralTLS([]string{"https://localhost"}, ttl, now)
	if err != nil {
		t.Fatal(err)
	}
	initial, err := cfg.GetCertificate(nil)
	if err != nil {
		t.Fatal(err)
	}
	first, err := x509.ParseCertificate(initial.Certificate[0])
	if err != nil {
		t.Fatal(err)
	}

	listener, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer listener.Close()
	server := &http.Server{
		TLSConfig: cfg,
		Handler: http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
			w.WriteHeader(http.StatusNoContent)
		}),
	}
	served := make(chan error, 1)
	go func() { served <- server.ServeTLS(listener, "", "") }()
	defer func() {
		if err := server.Close(); err != nil {
			t.Error(err)
		}
		if err := <-served; !errors.Is(err, http.ErrServerClosed) {
			t.Errorf("ServeTLS returned %v", err)
		}
	}()
	address := "https://" + listener.Addr().String()

	clientTrusting := func(cert *x509.Certificate) *http.Client {
		roots := x509.NewCertPool()
		roots.AddCert(cert)
		return &http.Client{
			Timeout: 5 * time.Second,
			Transport: &http.Transport{
				// Use a fresh handshake for each request so renewal cannot be masked by connection reuse.
				DisableKeepAlives: true,
				TLSClientConfig:   &tls.Config{RootCAs: roots, Time: now},
			},
		}
	}
	verifyRequest := func(client *http.Client, want *x509.Certificate) {
		t.Helper()
		resp, err := client.Get(address)
		if err != nil {
			t.Fatal(err)
		}
		defer resp.Body.Close()
		if resp.StatusCode != http.StatusNoContent {
			t.Fatalf("HTTPS status = %d, want %d", resp.StatusCode, http.StatusNoContent)
		}
		if resp.TLS == nil || len(resp.TLS.PeerCertificates) != 1 || !resp.TLS.PeerCertificates[0].Equal(want) {
			t.Fatal("HTTPS connection did not present the expected certificate")
		}
	}

	originalClient := clientTrusting(first)
	verifyRequest(originalClient, first)

	elapsed.Store(int64(ttl))
	resp, err := originalClient.Get(address)
	if err == nil {
		resp.Body.Close()
		t.Fatal("HTTPS connection still trusted the original certificate at expiry")
	}
	var verificationError *tls.CertificateVerificationError
	var unknownAuthority x509.UnknownAuthorityError
	if !errors.As(err, &verificationError) || !errors.As(err, &unknownAuthority) || len(verificationError.UnverifiedCertificates) != 1 {
		t.Fatalf("expected the new certificate to be untrusted, got %v", err)
	}
	second := verificationError.UnverifiedCertificates[0]
	if first.Equal(second) || bytes.Equal(first.RawSubjectPublicKeyInfo, second.RawSubjectPublicKeyInfo) {
		t.Fatal("HTTPS handshake did not present a fresh certificate and key at expiry")
	}
	if want := now().Add(ttl); !second.NotAfter.Equal(want) {
		t.Fatalf("renewed certificate expires at %v, want %v", second.NotAfter, want)
	}
	verifyRequest(clientTrusting(second), second)
}
