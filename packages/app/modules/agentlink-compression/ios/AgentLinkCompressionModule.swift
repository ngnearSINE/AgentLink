import ExpoModulesCore
import Foundation

public final class AgentLinkCompressionModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AgentLinkCompression")

    Function("decodeBase64") { (input: String) throws -> Data in
      guard let decoded = Data(base64Encoded: input, options: .ignoreUnknownCharacters) else {
        throw AgentLinkCompressionError.invalidStream
      }
      return decoded
    }

    AsyncFunction("deflateRaw") { (input: Data, _: Int?) throws -> Data in
      try DeflateRawCodec.deflate(input)
    }

    AsyncFunction("inflateRaw") { (input: Data, maxOutputBytes: Int) throws -> Data in
      try DeflateRawCodec.inflate(input, maxOutputBytes: maxOutputBytes)
    }
  }
}
