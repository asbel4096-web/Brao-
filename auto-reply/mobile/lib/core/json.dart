typedef J = Map<String, dynamic>;

/// Answers of the server, read without surprises: a missing value is empty, not a crash.
extension Read on Map {
  String s(String k) => this[k]?.toString() ?? '';
  num d(String k) => this[k] is num ? this[k] as num : 0;
  bool b(String k) => this[k] == true;
  J m(String k) => this[k] is Map ? (this[k] as Map).cast<String, dynamic>() : {};
  List<J> list(String k) => this[k] is List ? [for (final x in this[k] as List) if (x is Map) x.cast<String, dynamic>()] : [];
  List<String> strings(String k) => this[k] is List ? [for (final x in this[k] as List) '$x'] : [];
}
