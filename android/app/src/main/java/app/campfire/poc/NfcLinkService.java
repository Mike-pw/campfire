package app.campfire.poc;

import android.nfc.cardemulation.HostApduService;
import android.os.Bundle;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

/**
 * Tap-to-pair (spec v4 D5): while the "Add a friend" or group QR screen is open, this phone
 * acts as a standard NFC Forum Type 4 tag holding one link — the same living, one-time code
 * the QR shows. The other phone just touches the back: Android reads the link and opens
 * Campfire (or the website, if Campfire isn't installed yet). Nothing is shared otherwise.
 */
public class NfcLinkService extends HostApduService {
    private static final byte[] OK = { (byte) 0x90, 0x00 };
    private static final byte[] NOT_FOUND = { 0x6A, (byte) 0x82 };
    private static final byte[] SELECT_NDEF_APP = {
        0x00, (byte) 0xA4, 0x04, 0x00, 0x07, (byte) 0xD2, 0x76, 0x00, 0x00, (byte) 0x85, 0x01, 0x01 };
    private static final byte[] CC_FILE = { (byte) 0xE1, 0x03 };
    private static final byte[] NDEF_FILE = { (byte) 0xE1, 0x04 };
    // Capability container: version 2.0, max read 0x3B, max write 0x34, NDEF file E104,
    // max size 0x0400, read open, write denied.
    private static final byte[] CC = {
        0x00, 0x0F, 0x20, 0x00, 0x3B, 0x00, 0x34, 0x04, 0x06,
        (byte) 0xE1, 0x04, 0x04, 0x00, 0x00, (byte) 0xFF };

    private static volatile byte[] ndefFile = null; // NLEN (2 bytes) + NDEF message
    private byte[] selected = null;

    /** Set (or clear, with null) the https link this phone offers over NFC. */
    public static void setLink(String url) {
        if (url == null || !url.startsWith("https://")) {
            ndefFile = null;
            return;
        }
        byte[] rest = url.substring("https://".length()).getBytes(StandardCharsets.UTF_8);
        byte[] payload = new byte[rest.length + 1];
        payload[0] = 0x04; // URI prefix code: "https://"
        System.arraycopy(rest, 0, payload, 1, rest.length);
        // One short URI record: MB|ME|SR, TNF well-known, type "U".
        byte[] record = new byte[4 + payload.length];
        record[0] = (byte) 0xD1;
        record[1] = 0x01;
        record[2] = (byte) payload.length;
        record[3] = 'U';
        System.arraycopy(payload, 0, record, 4, payload.length);
        byte[] file = new byte[2 + record.length];
        file[0] = (byte) (record.length >> 8);
        file[1] = (byte) record.length;
        System.arraycopy(record, 0, file, 2, record.length);
        ndefFile = file;
    }

    @Override
    public byte[] processCommandApdu(byte[] apdu, Bundle extras) {
        byte[] file = ndefFile;
        if (file == null || apdu == null || apdu.length < 4) return NOT_FOUND;
        if (startsWith(apdu, SELECT_NDEF_APP)) {
            selected = null;
            return OK;
        }
        // SELECT by file id: 00 A4 00 0C 02 <id>
        if (apdu[1] == (byte) 0xA4 && apdu.length >= 7) {
            byte[] id = Arrays.copyOfRange(apdu, 5, 7);
            if (Arrays.equals(id, CC_FILE)) selected = CC;
            else if (Arrays.equals(id, NDEF_FILE)) selected = file;
            else return NOT_FOUND;
            return OK;
        }
        // READ BINARY: 00 B0 <offset hi> <offset lo> <length>
        if (apdu[1] == (byte) 0xB0 && selected != null && apdu.length >= 5) {
            int offset = ((apdu[2] & 0xFF) << 8) | (apdu[3] & 0xFF);
            int length = apdu[4] & 0xFF;
            if (offset > selected.length) return NOT_FOUND;
            int end = Math.min(selected.length, offset + length);
            byte[] out = new byte[end - offset + 2];
            System.arraycopy(selected, offset, out, 0, end - offset);
            out[out.length - 2] = (byte) 0x90;
            out[out.length - 1] = 0x00;
            return out;
        }
        return NOT_FOUND;
    }

    private static boolean startsWith(byte[] a, byte[] prefix) {
        if (a.length < prefix.length) return false;
        for (int i = 0; i < prefix.length; i++) if (a[i] != prefix[i]) return false;
        return true;
    }

    @Override
    public void onDeactivated(int reason) {
        selected = null;
    }
}
