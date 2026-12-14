import { execFile } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

export interface DshowHardwareConfigResult {
  configuredCrossbar: boolean;
  configuredDecoder: boolean;
}

const CSC_PATH = 'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe';
const HELPER_EXE_PATH = path.join(os.tmpdir(), 'led-dshow-cfg-v1.exe');
const HELPER_CS_PATH = path.join(os.tmpdir(), 'led-dshow-cfg-v1.cs');

const DSHOW_HELPER_CS = `
using System;
using System.Runtime.InteropServices;

public class LedDshowConfig {
    [ComImport, Guid("62BE5D10-60EB-11d0-BD3B-00A0C911CE86")]
    class CreateDevEnum {}

    [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("29840822-5B84-11D0-BD3B-00A0C911CE86")]
    interface ICreateDevEnum {
        [PreserveSig] int CreateClassEnumerator([In] ref Guid pType, [Out] out IEnumMoniker ppEnumMoniker, [In] int dwFlags);
    }

    [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("00000102-0000-0000-C000-000000000046")]
    interface IEnumMoniker {
        [PreserveSig] int Next(int celt, [Out, MarshalAs(UnmanagedType.LPArray, SizeParamIndex = 0)] IMoniker[] rgelt, IntPtr pceltFetched);
    }

    [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("0000000f-0000-0000-C000-000000000046")]
    interface IMoniker {
        void GetClassID(out Guid pClassID);
        int IsDirty();
        void Load(IntPtr pStm);
        void Save(IntPtr pStm, bool fClearDirty);
        void GetSizeMax(out long pcbSize);
        [PreserveSig] int BindToObject(IntPtr pbc, IntPtr pmkToLeft, [In] ref Guid riidResult, [Out, MarshalAs(UnmanagedType.IUnknown)] out object ppvResult);
        [PreserveSig] int BindToStorage(IntPtr pbc, IntPtr pmkToLeft, [In] ref Guid riid, [Out, MarshalAs(UnmanagedType.IUnknown)] out object ppvObj);
    }

    [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("55272A00-42CB-11CE-8135-00AA004BB851")]
    interface IPropertyBag {
        [PreserveSig] int Read([In, MarshalAs(UnmanagedType.LPWStr)] string pszPropName, [In, Out, MarshalAs(UnmanagedType.Struct)] ref object pVar, IntPtr pErrorLog);
    }

    [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("C6E13380-30AC-11d0-A18C-00A0C9118956")]
    interface IAMCrossbar {
        [PreserveSig] int get_PinCounts(out int OutputPinCount, out int InputPinCount);
        [PreserveSig] int CanRoute(int OutputPinIndex, int InputPinIndex);
        [PreserveSig] int Route(int OutputPinIndex, int InputPinIndex);
        [PreserveSig] int get_IsRoutedTo(int OutputPinIndex, out int InputPinIndex);
        [PreserveSig] int get_CrossbarPinInfo(bool IsInputPin, int PinIndex, out int PinIndexRelated, out int PhysicalType);
    }

    [ComImport, InterfaceType(ComInterfaceType.InterfaceIsIUnknown), Guid("C6E13350-30AC-11d0-A18C-00A0C9118956")]
    interface IAMAnalogVideoDecoder {
        [PreserveSig] int get_AvailableTVFormats(out int lAnalogVideoStandard);
        [PreserveSig] int put_TVFormat(int lAnalogVideoStandard);
        [PreserveSig] int get_TVFormat(out int plAnalogVideoStandard);
        [PreserveSig] int get_HorizontalLocked(out int plLocked);
        [PreserveSig] int put_VCRHorizontalLocking(int lVCRHorizontalLocking);
        [PreserveSig] int get_VCRHorizontalLocking(out int plVCRHorizontalLocking);
        [PreserveSig] int get_NumberOfLines(out int plNumberOfLines);
    }

    static string ReadFriendlyName(IMoniker moniker, Guid iidBag) {
        object bagObj = null;
        try {
            if (moniker.BindToStorage(IntPtr.Zero, IntPtr.Zero, ref iidBag, out bagObj) == 0 && bagObj != null) {
                object val = null;
                if (((IPropertyBag)bagObj).Read("FriendlyName", ref val, IntPtr.Zero) == 0 && val != null) {
                    return val.ToString();
                }
            }
        } catch {
        } finally {
            if (bagObj != null) {
                try { Marshal.ReleaseComObject(bagObj); } catch {}
            }
        }
        return "";
    }

    static bool MatchesCrossbar(string crossbarName, string deviceName) {
        string cbLower = crossbarName.ToLowerInvariant();
        string devLower = deviceName.ToLowerInvariant();
        if (cbLower == devLower) return true;
        string[] tokens = devLower.Split(new char[] { ' ', '-', '_' }, StringSplitOptions.RemoveEmptyEntries);
        foreach (string tok in tokens) {
            if (tok.Length >= 4 && cbLower.IndexOf(tok, StringComparison.OrdinalIgnoreCase) >= 0) {
                return true;
            }
        }
        return false;
    }

    static bool ConfigureCrossbar(ICreateDevEnum devEnum, Guid iidBag, Guid iidBF, string deviceName, int requestedPin) {
        Guid catCrossbar = new Guid("a799a801-a46d-11d0-a18c-00a02401dcd4");
        IEnumMoniker emCb = null;
        if (devEnum.CreateClassEnumerator(ref catCrossbar, out emCb, 0) != 0 || emCb == null) return false;

        IMoniker[] m = new IMoniker[1];
        IMoniker matchedMoniker = null;
        IMoniker soleFallback = null;
        int totalCount = 0;

        while (emCb.Next(1, m, IntPtr.Zero) == 0) {
            totalCount++;
            string fn = ReadFriendlyName(m[0], iidBag);
            if (matchedMoniker == null && MatchesCrossbar(fn, deviceName)) {
                matchedMoniker = m[0];
            } else {
                if (totalCount == 1) soleFallback = m[0];
                if (m[0] != matchedMoniker && m[0] != soleFallback) {
                    try { Marshal.ReleaseComObject(m[0]); } catch {}
                }
            }
        }

        IMoniker target = matchedMoniker != null ? matchedMoniker : (totalCount == 1 ? soleFallback : null);
        if (target == null) return false;

        object cbObj = null;
        bool ok = false;
        try {
            if (target.BindToObject(IntPtr.Zero, IntPtr.Zero, ref iidBF, out cbObj) == 0 && cbObj != null) {
                IAMCrossbar cb = cbObj as IAMCrossbar;
                if (cb != null) {
                    int outCnt = 0;
                    int inCnt = 0;
                    cb.get_PinCounts(out outCnt, out inCnt);

                    int chosenPin = -1;
                    if (requestedPin >= 0) {
                        if (requestedPin < inCnt && cb.CanRoute(0, requestedPin) == 0) {
                            chosenPin = requestedPin;
                        }
                    } else {
                        for (int i = 0; i < inCnt; i++) {
                            int rel = -1;
                            int pt = 0;
                            cb.get_CrossbarPinInfo(true, i, out rel, out pt);
                            if (pt == 2 && cb.CanRoute(0, i) == 0) {
                                chosenPin = i;
                                break;
                            }
                        }
                    }

                    if (chosenPin >= 0 && outCnt > 0) {
                        int hr0 = cb.Route(0, chosenPin);
                        if (hr0 == 0) {
                            int relIn = -1;
                            int ptIn = 0;
                            cb.get_CrossbarPinInfo(true, chosenPin, out relIn, out ptIn);
                            if (relIn >= 0 && outCnt > 1 && cb.CanRoute(1, relIn) == 0) {
                                cb.Route(1, relIn);
                            }
                            ok = true;
                        }
                    }
                }
            }
        } finally {
            if (cbObj != null) { try { Marshal.ReleaseComObject(cbObj); } catch {} }
            if (matchedMoniker != null) { try { Marshal.ReleaseComObject(matchedMoniker); } catch {} }
            if (soleFallback != null && soleFallback != matchedMoniker) { try { Marshal.ReleaseComObject(soleFallback); } catch {} }
            try { Marshal.ReleaseComObject(emCb); } catch {}
        }
        return ok;
    }

    static bool ConfigureDecoder(ICreateDevEnum devEnum, Guid iidBag, Guid iidBF, string deviceName, string standard) {
        Guid catVid = new Guid("860BB310-5D01-11D0-BD3B-00A0C911CE86");
        IEnumMoniker emV = null;
        if (devEnum.CreateClassEnumerator(ref catVid, out emV, 0) != 0 || emV == null) return false;

        IMoniker[] m = new IMoniker[1];
        bool ok = false;
        while (emV.Next(1, m, IntPtr.Zero) == 0) {
            string fn = ReadFriendlyName(m[0], iidBag);
            if (!fn.Equals(deviceName, StringComparison.OrdinalIgnoreCase)) {
                try { Marshal.ReleaseComObject(m[0]); } catch {}
                continue;
            }
            object capObj = null;
            try {
                if (m[0].BindToObject(IntPtr.Zero, IntPtr.Zero, ref iidBF, out capObj) == 0 && capObj != null) {
                    IAMAnalogVideoDecoder dec = capObj as IAMAnalogVideoDecoder;
                    if (dec != null) {
                        int avail = 0;
                        dec.get_AvailableTVFormats(out avail);
                        int PAL_B = 0x10;
                        int NTSC_M = 0x01;

                        if (standard == "pal") {
                            ok = (dec.put_TVFormat(PAL_B) == 0);
                        } else if (standard == "ntsc") {
                            ok = (dec.put_TVFormat(NTSC_M) == 0);
                        } else {
                            if ((avail & PAL_B) != 0) {
                                int hrPal = dec.put_TVFormat(PAL_B);
                                System.Threading.Thread.Sleep(200);
                                int locked = 0;
                                int lines = 0;
                                dec.get_HorizontalLocked(out locked);
                                dec.get_NumberOfLines(out lines);
                                if (locked == 0 && lines != 625 && (avail & NTSC_M) != 0) {
                                    dec.put_TVFormat(NTSC_M);
                                    System.Threading.Thread.Sleep(200);
                                    int lockedNtsc = 0;
                                    dec.get_HorizontalLocked(out lockedNtsc);
                                    if (lockedNtsc == 0) {
                                        dec.put_TVFormat(PAL_B);
                                    }
                                }
                                ok = (hrPal == 0);
                            } else if ((avail & NTSC_M) != 0) {
                                ok = (dec.put_TVFormat(NTSC_M) == 0);
                            }
                        }
                    }
                }
            } finally {
                if (capObj != null) { try { Marshal.ReleaseComObject(capObj); } catch {} }
                try { Marshal.ReleaseComObject(m[0]); } catch {}
            }
            break;
        }
        try { Marshal.ReleaseComObject(emV); } catch {}
        return ok;
    }

    public static int Main(string[] args) {
        if (args.Length < 3) return 1;
        string deviceName = args[0];
        int pin = -1;
        int.TryParse(args[1], out pin);
        string standard = (args[2] ?? "auto").ToLowerInvariant();

        ICreateDevEnum devEnum = null;
        try {
            devEnum = (ICreateDevEnum)new CreateDevEnum();
            Guid iidBag = new Guid("55272A00-42CB-11CE-8135-00AA004BB851");
            Guid iidBF = new Guid("56a86895-0ad4-11ce-b03a-0020af0ba770");

            if (ConfigureCrossbar(devEnum, iidBag, iidBF, deviceName, pin)) {
                Console.WriteLine("CROSSBAR_OK");
            }
            if (ConfigureDecoder(devEnum, iidBag, iidBF, deviceName, standard)) {
                Console.WriteLine("DECODER_OK");
            }
        } catch {
            return 2;
        } finally {
            if (devEnum != null) { try { Marshal.ReleaseComObject(devEnum); } catch {} }
        }
        return 0;
    }
}
`;

let compilePromise: Promise<boolean> | null = null;

async function ensureHelperExe(): Promise<boolean> {
  if (process.platform !== 'win32') return false;
  if (fs.existsSync(HELPER_EXE_PATH)) return true;
  if (!fs.existsSync(CSC_PATH)) return false;

  if (!compilePromise) {
    compilePromise = new Promise<boolean>((resolve) => {
      try {
        fs.writeFileSync(HELPER_CS_PATH, DSHOW_HELPER_CS, 'utf-8');
      } catch {
        resolve(false);
        return;
      }

      execFile(
        CSC_PATH,
        ['/nologo', '/optimize', '/target:exe', `/out:${HELPER_EXE_PATH}`, HELPER_CS_PATH],
        { windowsHide: true, timeout: 10000 },
        (err) => {
          resolve(!err && fs.existsSync(HELPER_EXE_PATH));
        }
      );
    }).finally(() => {
      compilePromise = null;
    });
  }

  return compilePromise;
}

export async function configureDshowHardware(
  deviceName: string,
  crossbarPin: number,
  videoStandard: 'auto' | 'pal' | 'ntsc'
): Promise<DshowHardwareConfigResult> {
  if (process.platform !== 'win32' || !deviceName.trim()) {
    return { configuredCrossbar: false, configuredDecoder: false };
  }

  const ready = await ensureHelperExe();
  if (!ready) {
    return { configuredCrossbar: false, configuredDecoder: false };
  }

  return new Promise<DshowHardwareConfigResult>((resolve) => {
    execFile(
      HELPER_EXE_PATH,
      [deviceName.trim(), String(crossbarPin), videoStandard],
      { windowsHide: true, timeout: 5000 },
      (err, stdout) => {
        if (err) {
          resolve({ configuredCrossbar: false, configuredDecoder: false });
          return;
        }
        const text = String(stdout ?? '');
        resolve({
          configuredCrossbar: text.includes('CROSSBAR_OK'),
          configuredDecoder: text.includes('DECODER_OK'),
        });
      }
    );
  });
}
