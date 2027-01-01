package server

import (
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"fmt"
	"net"
	"net/url"
	"sync"
	"time"
)

// Generate once at startup, then lazily replace expired credentials. TLS
// handshakes may run concurrently, so never mutate a published certificate.
func ephemeralTLS(urls []string, ttl time.Duration, now func() time.Time) (*tls.Config, error) {
	if ttl < time.Second {
		return nil, fmt.Errorf("https-ttl must be at least 1s")
	}
	template := x509.Certificate{
		KeyUsage:    x509.KeyUsageDigitalSignature,
		ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageServerAuth},
		IPAddresses: []net.IP{net.IPv4(127, 0, 0, 1), net.IPv6loopback},
	}
	for _, raw := range urls {
		u, err := url.Parse(raw)
		if err != nil {
			return nil, err
		}
		if ip := net.ParseIP(u.Hostname()); ip != nil {
			template.IPAddresses = append(template.IPAddresses, ip)
		} else {
			template.DNSNames = append(template.DNSNames, u.Hostname())
		}
	}
	var mu sync.Mutex
	var current *tls.Certificate
	get := func(_ *tls.ClientHelloInfo) (*tls.Certificate, error) {
		mu.Lock()
		defer mu.Unlock()
		t := now()
		if current != nil && t.Before(template.NotAfter) {
			return current, nil
		}
		key, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
		if err != nil {
			return nil, err
		}
		// X.509 validity timestamps have whole-second precision.
		next := template
		next.NotBefore = t.Truncate(time.Second)
		next.NotAfter = t.Add(ttl).Truncate(time.Second)
		der, err := x509.CreateCertificate(rand.Reader, &next, &next, &key.PublicKey, key)
		if err != nil {
			return nil, err
		}
		template.NotAfter = next.NotAfter
		current = &tls.Certificate{Certificate: [][]byte{der}, PrivateKey: key}
		return current, nil
	}
	if _, err := get(nil); err != nil {
		return nil, err
	}
	return &tls.Config{GetCertificate: get}, nil
}
