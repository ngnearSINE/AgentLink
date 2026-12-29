package dev.ngnear.agentlink.compression

import android.util.Base64
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class AgentLinkCompressionModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AgentLinkCompression")

    Function("decodeBase64") { input: String ->
      Base64.decode(input, Base64.DEFAULT)
    }

    AsyncFunction("deflateRaw") { input: ByteArray, level: Int? ->
      DeflateRawCodec.deflate(input, level ?: DeflateRawCodec.DEFAULT_LEVEL)
    }

    AsyncFunction("inflateRaw") { input: ByteArray, maxOutputBytes: Int ->
      DeflateRawCodec.inflate(input, maxOutputBytes)
    }
  }
}
