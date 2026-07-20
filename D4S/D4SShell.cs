using System;
using System.Net;
using System.Threading.Tasks;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;

// ---------- ---------- ---------- ---------- ----------
// D4SIconSize
// ---------- ---------- ---------- ---------- ----------
/**
 * アイコンのサイズ
 */
public enum IconSize
{
	Small   = 16,
	Normal  = 24,
	Big     = 32,
	Bigger  = 48,
	Biggest = 256
}

// ---------- ---------- ---------- ---------- ----------
// D4SShell
// ---------- ---------- ---------- ---------- ----------
/**
 * Window.Shell から情報を得るためのヘルパー
 */
public static class D4SShell
{
	// ---------- ---------- ----------
	// SHGetFileInfo
	// ---------- ---------- ----------

	[DllImport("shell32.dll", CharSet = CharSet.Unicode)]
	private static extern IntPtr SHGetFileInfo(
		string pszPath,
		uint dwFileAttributes,
		out SHFILEINFO psfi,
		uint cbFileInfo,
		uint uFlags
	);

	[StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
	private struct SHFILEINFO
	{
		public IntPtr hIcon;
		public int iIcon;
		public uint dwAttributes;

		[MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)]
		public string szDisplayName;

		[MarshalAs(UnmanagedType.ByValTStr, SizeConst = 80)]
		public string szTypeName;
	}

	private const uint SHGFI_ICON      = 0x000000100;
	private const uint SHGFI_LARGEICON = 0x000000000;
	private const uint SHGFI_SMALLICON = 0x000000001;

	// ---------- ---------- ----------
	// DestroyIcon
	// ---------- ---------- ----------

	[DllImport("user32.dll")]
	private static extern bool DestroyIcon(IntPtr hIcon);

	// ---------- ---------- ----------
	// GetIcon
	// ---------- ---------- ----------
	/**
	 * ファイルパスからアイコンを取得する
	 */
	public static Bitmap GetIcon(string path, IconSize size = IconSize.Normal)
	{
		int pixelSize = (int)size;

		SHFILEINFO info;

		uint flag = SHGFI_ICON;

		if (pixelSize >= 32)
			flag |= SHGFI_LARGEICON;
		else
			flag |= SHGFI_SMALLICON;

		IntPtr result = SHGetFileInfo(
			path,
			0,
			out info,
			(uint)Marshal.SizeOf(typeof(SHFILEINFO)),
			flag
		);

		if (result == IntPtr.Zero || info.hIcon == IntPtr.Zero)
			return null;

		try
		{
			return CreateBitmapFromIcon(info.hIcon, pixelSize);
		}

		finally
		{
			DestroyIcon(info.hIcon);
		}
	}

	// ---------- ---------- ----------
	// CreateBitmapFromIcon
	// ---------- ---------- ----------
	/**
	 * アイコンからビットマップに変換
	 */
	private static Bitmap CreateBitmapFromIcon(IntPtr hIcon, int size)
	{
		using (Icon icon = Icon.FromHandle(hIcon))
		{
			Bitmap bitmap = new Bitmap(
				size,
				size,
				PixelFormat.Format32bppArgb
			);

			using (Graphics g = Graphics.FromImage(bitmap))
			{
				g.DrawIcon(icon, 0, 0);
			}

			return bitmap;
		}
	}
}
