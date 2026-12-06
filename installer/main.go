// Vas Clipper Setup — установщик одним exe-файлом.
// Внутри лежит архив с проектом (payload.zip). Установщик распаковывает его во
// временную папку и запускает install.ps1: тот ставит Python-окружение, ffmpeg,
// yt-dlp и создаёт ярлык «Vas Clipper».
package main

import (
	"archive/zip"
	"bufio"
	"bytes"
	_ "embed"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
)

//go:embed payload.zip
var payload []byte

func enableUTF8() {
	k := syscall.NewLazyDLL("kernel32.dll")
	k.NewProc("SetConsoleOutputCP").Call(65001)
	k.NewProc("SetConsoleCP").Call(65001)
}

func extract(dst string) error {
	zr, err := zip.NewReader(bytes.NewReader(payload), int64(len(payload)))
	if err != nil {
		return err
	}
	base := filepath.Clean(dst) + string(os.PathSeparator)
	for _, f := range zr.File {
		target := filepath.Join(dst, filepath.FromSlash(f.Name))
		if !strings.HasPrefix(target, base) {
			return fmt.Errorf("недопустимый путь в архиве: %s", f.Name)
		}
		if f.FileInfo().IsDir() {
			if err := os.MkdirAll(target, 0o755); err != nil {
				return err
			}
			continue
		}
		if err := os.MkdirAll(filepath.Dir(target), 0o755); err != nil {
			return err
		}
		rc, err := f.Open()
		if err != nil {
			return err
		}
		out, err := os.Create(target)
		if err != nil {
			rc.Close()
			return err
		}
		_, err = io.Copy(out, rc)
		rc.Close()
		out.Close()
		if err != nil {
			return err
		}
	}
	return nil
}

func pause() {
	fmt.Print("\nНажмите Enter, чтобы закрыть окно…")
	bufio.NewReader(os.Stdin).ReadString('\n')
}

func fail(msg string) {
	fmt.Println("\n[X] " + msg)
	pause()
	os.Exit(1)
}

func main() {
	enableUTF8()
	fmt.Println("==========================================")
	fmt.Println("   Vas Clipper — установка")
	fmt.Println("==========================================")
	fmt.Println("Нужен интернет: скачаются Python-окружение, ffmpeg и yt-dlp (несколько минут).")
	fmt.Println()

	tmp, err := os.MkdirTemp("", "vas-clipper-setup-")
	if err != nil {
		fail("Не удалось создать временную папку: " + err.Error())
	}
	defer os.RemoveAll(tmp)

	fmt.Println("==> Распаковка файлов установщика…")
	if err := extract(tmp); err != nil {
		fail("Ошибка распаковки: " + err.Error())
	}

	ps, err := exec.LookPath("powershell.exe")
	if err != nil {
		fail("PowerShell не найден. Нужна Windows 10/11 со штатным PowerShell.")
	}
	args := []string{"-NoProfile", "-ExecutionPolicy", "Bypass", "-File", filepath.Join(tmp, "install.ps1")}
	args = append(args, os.Args[1:]...)
	cmd := exec.Command(ps, args...)
	cmd.Stdin, cmd.Stdout, cmd.Stderr = os.Stdin, os.Stdout, os.Stderr
	if err := cmd.Run(); err != nil {
		fail("Установка завершилась с ошибкой: " + err.Error() + "\nПришлите текст из этого окна разработчику.")
	}
	fmt.Println("\n[OK] Готово! Запускайте Vas Clipper ярлыком на рабочем столе.")
	pause()
}
