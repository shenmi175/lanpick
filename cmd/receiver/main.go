package main

import (
	"flag"
	"fmt"
	"lanpick"
	"lanpick/core"
	"log"
	"path/filepath"
)

func main() {
	root := flag.String("root", "", "data directory")
	host := flag.String("addr", "127.0.0.1:8787", "listen")
	flag.Parse()
	if *root == "" {
		log.Fatal("specify -root")
	}
	s, e := core.New(*root, filepath.Join(*root, "received"))
	if e != nil {
		log.Fatal(e)
	}
	if e = s.Start(*host, lanpick.Assets("mobile")); e != nil {
		log.Fatal(e)
	}
	view := s.View("")
	fmt.Println(view.URL)
	fmt.Println(view.PIN)
	select {}
}
